/**
 * Express rate-limiting middleware with pluggable store interface.
 *
 * Serverless deployment note (Vercel):
 * MemoryRateLimitStore enforces best-effort rate limiting per warm serverless
 * instance only. Across horizontally scaled lambdas or cold starts, an external
 * shared store (e.g., Upstash Redis via `@upstash/ratelimit`) or Vercel WAF
 * edge rate-limiting rules is required for strict global enforcement.
 */
class MemoryRateLimitStore {
  constructor({ maxEntries = 5000 } = {}) {
    this.maxEntries = maxEntries;
    this.buckets = new Map();
  }

  sweepExpired(now) {
    for (const [key, entry] of this.buckets.entries()) {
      if (entry.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  async increment(key, windowMs) {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= this.maxEntries) {
        this.sweepExpired(now);
        while (this.buckets.size >= this.maxEntries) {
          const oldestKey = this.buckets.keys().next().value;
          if (!oldestKey) break;
          this.buckets.delete(oldestKey);
        }
      }
      const fresh = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, fresh);
      return { ...fresh };
    }

    existing.count += 1;
    // Refresh insertion order for approximate LRU retention
    this.buckets.delete(key);
    this.buckets.set(key, existing);
    return { ...existing };
  }

  clear() {
    this.buckets.clear();
  }
}

/**
 * Optional shared distributed rate-limit store backed by Upstash Redis REST API.
 * Requires UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN; uses native
 * fetch without adding unconfigured external dependencies.
 */
class UpstashRestRateLimitStore {
  constructor({
    restUrl,
    restToken,
    prefix = 'joydeal:rl:',
    fetchImpl = (...args) => fetch(...args),
  }) {
    this.restUrl = String(restUrl || '').replace(/\/+$/, '');
    this.restToken = String(restToken || '').trim();
    this.prefix = prefix;
    this.fetchImpl = fetchImpl;
  }

  async increment(key, windowMs) {
    if (!this.restUrl || !this.restToken) {
      throw new Error('Upstash Redis REST credentials are not configured.');
    }

    const redisKey = `${this.prefix}${key}`;
    const response = await this.fetchImpl(`${this.restUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['PTTL', redisKey],
      ]),
    });

    if (!response.ok) {
      throw new Error(`Upstash REST rate limit failed with status ${response.status}.`);
    }

    const payload = await response.json();
    const count = Number(payload?.[0]?.result || 0);
    let ttlMs = Number(payload?.[1]?.result ?? -1);

    if (count === 1 || ttlMs < 0) {
      await this.fetchImpl(`${this.restUrl}/pexpire/${encodeURIComponent(redisKey)}/${windowMs}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.restToken}` },
      }).catch(() => {});
      ttlMs = windowMs;
    }

    return {
      count,
      resetAt: Date.now() + Math.max(1000, ttlMs),
    };
  }
}

function createDefaultRateLimitStore() {
  const restUrl = String(process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const restToken = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (restUrl && restToken) {
    return new UpstashRestRateLimitStore({ restUrl, restToken });
  }
  return new MemoryRateLimitStore();
}

function getClientIp(req) {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw).trim() || 'unknown';
}

function createRateLimiter({
  windowMs,
  max,
  message = 'Too many requests. Please try again later.',
  keyGenerator = (req) => getClientIp(req),
  store = new MemoryRateLimitStore(),
} = {}) {
  return async (req, res, next) => {
    try {
      const key = String(keyGenerator(req) || 'anonymous');
      const { count, resetAt } = await store.increment(key, windowMs);
      const remaining = Math.max(0, max - count);
      const resetSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));

      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAt / 1000)));

      if (count > max) {
        res.setHeader('Retry-After', String(resetSeconds));
        return res.status(429).json({
          success: false,
          code: 'RATE_LIMITED',
          message,
          retryAfterSeconds: resetSeconds,
        });
      }

      return next();
    } catch (err) {
      // Never block legitimate users if a transient rate-limit store error occurs
      return next();
    }
  };
}

function createAuthAndUploadRateLimiters({ store = createDefaultRateLimitStore() } = {}) {
  const FIFTEEN_MIN_MS = 15 * 60 * 1000;
  const ONE_HOUR_MS = 60 * 60 * 1000;

  const loginAccountLimiter = createRateLimiter({
    windowMs: FIFTEEN_MIN_MS,
    max: 10,
    store,
    keyGenerator: (req) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      return `login:acct:${getClientIp(req)}:${email || 'none'}`;
    },
    message: 'Too many sign-in attempts for this account. Please wait 15 minutes and try again.',
  });

  const loginIpLimiter = createRateLimiter({
    windowMs: FIFTEEN_MIN_MS,
    max: 40,
    store,
    keyGenerator: (req) => `login:ip:${getClientIp(req)}`,
    message: 'Too many sign-in attempts from your network. Please wait before trying again.',
  });

  const registerLimiter = createRateLimiter({
    windowMs: ONE_HOUR_MS,
    max: 10,
    store,
    keyGenerator: (req) => `register:ip:${getClientIp(req)}`,
    message: 'Too many registration attempts. Please try again later.',
  });

  const customizationUploadLimiter = createRateLimiter({
    windowMs: FIFTEEN_MIN_MS,
    max: 30,
    store,
    keyGenerator: (req) => `custom-upload:${req.user?.id || getClientIp(req)}`,
    message: 'Too many customization image uploads. Please wait a few minutes before uploading again.',
  });

  return {
    store,
    loginRateLimiters: [loginIpLimiter, loginAccountLimiter],
    registerRateLimiter: registerLimiter,
    customizationUploadRateLimiter: customizationUploadLimiter,
  };
}

const defaultLimiters = createAuthAndUploadRateLimiters();

module.exports = {
  MemoryRateLimitStore,
  UpstashRestRateLimitStore,
  createDefaultRateLimitStore,
  getClientIp,
  createRateLimiter,
  createAuthAndUploadRateLimiters,
  ...defaultLimiters,
};

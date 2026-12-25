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

function createAuthAndUploadRateLimiters({ store = new MemoryRateLimitStore() } = {}) {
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
  getClientIp,
  createRateLimiter,
  createAuthAndUploadRateLimiters,
  ...defaultLimiters,
};

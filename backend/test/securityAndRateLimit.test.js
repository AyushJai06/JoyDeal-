const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { securityHeaders } = require('../src/middleware/securityHeadersMiddleware');
const {
  MemoryRateLimitStore,
  UpstashRestRateLimitStore,
  createDefaultRateLimitStore,
  createRateLimiter,
  createAuthAndUploadRateLimiters,
} = require('../src/middleware/rateLimitMiddleware');

async function startTempServer(app) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('API app sets security headers, removes X-Powered-By, and applies strict API CSP', async () => {
  const app = require('../src/app');
  const { baseUrl, close } = await startTempServer(app);

  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { 'x-forwarded-proto': 'https' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(
      res.headers.get('content-security-policy'),
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    );
    assert.match(res.headers.get('strict-transport-security') || '', /max-age=63072000/);
  } finally {
    await close();
  }
});

test('trust proxy safely trusts 1 hop on Vercel and ignores spoofed client X-Forwarded-For chains', async () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  delete require.cache[require.resolve('../src/app')];
  const app = require('../src/app');

  try {
    assert.equal(app.get('trust proxy'), 1);

    const probeApp = express();
    probeApp.set('trust proxy', 1);
    probeApp.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const { baseUrl, close } = await startTempServer(probeApp);

    try {
      const res = await fetch(`${baseUrl}/ip`, {
        headers: { 'x-forwarded-for': '203.0.113.99, 198.51.100.7' },
      });
      const body = await res.json();
      assert.equal(body.ip, '198.51.100.7');
    } finally {
      await close();
    }
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    delete require.cache[require.resolve('../src/app')];
  }
});

test('auth and customization upload rate limiters throttle abuse while preserving legitimate users', async () => {
  const limiters = createAuthAndUploadRateLimiters();
  const app = express();
  app.use(securityHeaders);
  app.use(express.json());

  app.post('/auth/login', ...limiters.loginRateLimiters, (_req, res) => res.status(200).json({ ok: true }));
  app.post('/auth/register', limiters.registerRateLimiter, (_req, res) => res.status(201).json({ ok: true }));
  app.post(
    '/cart/customization-image',
    (req, _res, next) => {
      req.user = { id: req.headers['x-test-user'] || 'user-a' };
      next();
    },
    limiters.customizationUploadRateLimiter,
    (_req, res) => res.status(201).json({ ok: true })
  );

  const { baseUrl, close } = await startTempServer(app);
  try {
    // 10 login attempts for same account succeed, 11th returns 429
    for (let i = 0; i < 10; i += 1) {
      const r = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'target@example.com', password: 'wrong' }),
      });
      assert.equal(r.status, 200);
    }

    const blockedLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'target@example.com', password: 'wrong' }),
    });
    assert.equal(blockedLogin.status, 429);
    const blockedBody = await blockedLogin.json();
    assert.equal(blockedBody.code, 'RATE_LIMITED');
    assert.ok(Number(blockedLogin.headers.get('retry-after')) > 0);

    // Legitimate other account from same network still succeeds under IP cap (40)
    const otherUserLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'legit@example.com', password: 'right' }),
    });
    assert.equal(otherUserLogin.status, 200);

    // Register allows 10 requests and blocks the 11th
    for (let i = 0; i < 10; i += 1) {
      const r = await fetch(`${baseUrl}/auth/register`, { method: 'POST' });
      assert.equal(r.status, 201);
    }
    const blockedReg = await fetch(`${baseUrl}/auth/register`, { method: 'POST' });
    assert.equal(blockedReg.status, 429);

    // Customization upload allows 30 for user-a, blocks 31st, while user-b remains unaffected
    for (let i = 0; i < 30; i += 1) {
      const r = await fetch(`${baseUrl}/cart/customization-image`, {
        method: 'POST',
        headers: { 'x-test-user': 'user-a' },
      });
      assert.equal(r.status, 201);
    }
    const blockedUploadA = await fetch(`${baseUrl}/cart/customization-image`, {
      method: 'POST',
      headers: { 'x-test-user': 'user-a' },
    });
    assert.equal(blockedUploadA.status, 429);

    const allowedUploadB = await fetch(`${baseUrl}/cart/customization-image`, {
      method: 'POST',
      headers: { 'x-test-user': 'user-b' },
    });
    assert.equal(allowedUploadB.status, 201);
  } finally {
    await close();
  }
});

test('rate limiter fails open cleanly if store throws an error', async () => {
  const brokenStore = {
    async increment() {
      throw new Error('Transient store outage');
    },
  };
  const limiter = createRateLimiter({ windowMs: 60000, max: 5, store: brokenStore });
  const app = express();
  app.get('/ok', limiter, (_req, res) => res.status(200).json({ ok: true }));

  const { baseUrl, close } = await startTempServer(app);
  try {
    const res = await fetch(`${baseUrl}/ok`);
    assert.equal(res.status, 200);
  } finally {
    await close();
  }
});

test('UpstashRestRateLimitStore uses pipeline INCR/PEXPIRE when configured and falls back cleanly when unset', async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  assert.ok(createDefaultRateLimitStore() instanceof MemoryRateLimitStore);

  try {
    const calls = [];
    let count = 0;
    const upstashStore = new UpstashRestRateLimitStore({
      restUrl: 'https://mock-upstash.example.com/',
      restToken: 'mock-token',
      fetchImpl: async (url, opts) => {
        calls.push({ url, opts });
        if (url.endsWith('/pipeline')) {
          count += 1;
          return {
            ok: true,
            status: 200,
            json: async () => [{ result: count }, { result: count === 1 ? -1 : 50000 }],
          };
        }
        return { ok: true, status: 200, json: async () => ({ result: 1 }) };
      },
    });

    const first = await upstashStore.increment('login:test', 60000);
    assert.equal(first.count, 1);
    assert.equal(calls.length, 2); // pipeline + pexpire on first increment

    const second = await upstashStore.increment('login:test', 60000);
    assert.equal(second.count, 2);
    assert.equal(calls.length, 3); // pipeline only when TTL is active

    process.env.UPSTASH_REDIS_REST_URL = 'https://mock-upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
    assert.ok(createDefaultRateLimitStore() instanceof UpstashRestRateLimitStore);
  } finally {
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
  }
});

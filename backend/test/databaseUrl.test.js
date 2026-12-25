const test = require('node:test');
const assert = require('node:assert/strict');
const { withPrismaPoolDefaults } = require('../src/config/databaseUrl');

test('adds bounded Prisma pool defaults without changing the endpoint', () => {
  const input =
    'postgresql://joydeal:local-test-password@ep-example-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&connect_timeout=15';
  const result = new URL(withPrismaPoolDefaults(input));

  assert.equal(result.hostname, 'ep-example-pooler.us-east-1.aws.neon.tech');
  assert.equal(result.pathname, '/neondb');
  assert.equal(result.searchParams.get('connect_timeout'), '15');
  assert.equal(result.searchParams.get('connection_limit'), '10');
  assert.equal(result.searchParams.get('pool_timeout'), '20');
});

test('preserves explicit Prisma pool settings', () => {
  const input =
    'postgresql://joydeal:local-test-password@ep-example-pooler.us-east-1.aws.neon.tech/neondb?connection_limit=3&pool_timeout=12&connect_timeout=8';
  const result = new URL(withPrismaPoolDefaults(input));

  assert.equal(result.searchParams.get('connection_limit'), '3');
  assert.equal(result.searchParams.get('pool_timeout'), '12');
  assert.equal(result.searchParams.get('connect_timeout'), '8');
});

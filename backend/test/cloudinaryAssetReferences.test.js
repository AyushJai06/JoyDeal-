const test = require('node:test');
const assert = require('node:assert/strict');
const {
  lockCloudinaryAssetReferences,
  withCloudinaryAssetReferenceLock,
} = require('../src/services/cloudinaryAssetReferences');

test('asset reference locks are acquired once per id in stable order before writes', async () => {
  const events = [];
  const tx = {
    async $executeRaw(strings, ...values) {
      events.push({ sql: strings.join('?'), values });
      return [];
    },
  };
  let transactionOptions;
  const db = {
    async $transaction(callback, options) {
      transactionOptions = options;
      return callback(tx);
    },
  };

  await withCloudinaryAssetReferenceLock(db, ['asset-b', 'asset-a', 'asset-b'], async () => {
    events.push('write');
  });

  assert.equal(events.length, 3);
  assert.match(events[0].sql, /pg_advisory_xact_lock/);
  assert.deepEqual(events[0].values, ['asset-a']);
  assert.deepEqual(events[1].values, ['asset-b']);
  assert.equal(events[2], 'write');
  assert.deepEqual(transactionOptions, { maxWait: 10000, timeout: 25000 });
});

test('asset reference lock helper supports transactional slide updates', async () => {
  const locked = [];
  const tx = {
    async $executeRaw(_strings, ...values) {
      locked.push(values[0]);
      return [];
    },
  };

  await lockCloudinaryAssetReferences(tx, ['old-id', 'new-id']);
  assert.deepEqual(locked, ['new-id', 'old-id']);
});

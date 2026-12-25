const test = require('node:test');
const assert = require('node:assert/strict');
const { errorHandler } = require('../src/middleware/errorMiddleware');

test('maps Prisma pool timeouts to a retryable service-unavailable response', () => {
  const error = Object.assign(new Error('pool timeout detail'), { code: 'P2024' });
  const response = {
    statusCode: null,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };

  errorHandler(error, {}, response, () => {});

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.payload, {
    success: false,
    message: 'Database is busy. Please retry shortly.',
  });
});

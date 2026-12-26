const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { validateUpdateProfile } = require('../src/validators/userValidator');
const { createUserService } = require('../src/services/userService');
const userRoutes = require('../src/routes/userRoutes');
const { errorHandler } = require('../src/middleware/errorMiddleware');

function createUserDb() {
  const rows = [
    {
      id: 'user-active-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '9876543210',
      password: 'hashed-secret-never-exposed',
      role: 'CUSTOMER',
      isActive: true,
      lastLoginAt: new Date('2026-12-25T10:00:00Z'),
      createdAt: new Date('2026-12-20T10:00:00Z'),
      updatedAt: new Date('2026-12-25T10:00:00Z'),
    },
    {
      id: 'user-inactive-1',
      name: 'Inactive Customer',
      email: 'disabled@example.com',
      phone: null,
      password: 'hashed-secret-never-exposed',
      role: 'CUSTOMER',
      isActive: false,
      lastLoginAt: null,
      createdAt: new Date('2026-12-20T10:00:00Z'),
      updatedAt: new Date('2026-12-25T10:00:00Z'),
    },
  ];

  function pick(row, select) {
    if (!select) return { ...row };
    return Object.fromEntries(
      Object.entries(select)
        .filter(([, include]) => include)
        .map(([key]) => [key, row[key]])
    );
  }

  let lastUpdateArgs = null;

  return {
    getLastUpdateArgs: () => lastUpdateArgs,
    user: {
      async findUnique({ where, select }) {
        const match = rows.find((item) => item.id === where.id);
        return match ? pick(match, select) : null;
      },
      async update({ where, data, select }) {
        lastUpdateArgs = { where, data };
        const match = rows.find((item) => item.id === where.id);
        if (!match) throw new Error('missing');
        Object.assign(match, data, { updatedAt: new Date() });
        return pick(match, select);
      },
    },
  };
}

test('validateUpdateProfile allows valid name/phone and rejects restricted security fields', () => {
  assert.equal(validateUpdateProfile({ name: 'Asha Rao', phone: '9876543210' }).length, 0);
  assert.equal(validateUpdateProfile({ phone: '' }).length, 0);
  assert.ok(validateUpdateProfile({}).length > 0);
  assert.ok(validateUpdateProfile({ name: 'A' }).length > 0);
  assert.ok(validateUpdateProfile({ phone: '123' }).length > 0);

  for (const field of ['role', 'isActive', 'password', 'email', 'lastLoginAt', 'id']) {
    const errors = validateUpdateProfile({ name: 'Asha Rao', [field]: 'tamper' });
    assert.ok(errors.some((e) => e.field === field), `Expected error for restricted field ${field}`);
  }
});

test('userService.getUserProfile returns sanitized customer data without password and blocks inactive accounts', async () => {
  const db = createUserDb();
  const service = createUserService({ db, checkLifecycleColumns: async () => true });

  const profile = await service.getUserProfile('user-active-1');
  assert.equal(profile.email, 'ada@example.com');
  assert.equal('password' in profile, false);

  await assert.rejects(
    service.getUserProfile('user-inactive-1'),
    (err) => err.statusCode === 403
  );
});

test('userService.updateUserProfile persists only allowlisted name and phone fields', async () => {
  const db = createUserDb();
  const service = createUserService({ db, checkLifecycleColumns: async () => true });

  const updated = await service.updateUserProfile('user-active-1', {
    name: '  Ada Updated  ',
    phone: '9988776655',
    role: 'ADMIN',
    isActive: false,
    password: 'hacked',
  });

  assert.equal(updated.name, 'Ada Updated');
  assert.equal(updated.phone, '9988776655');
  assert.equal(updated.role, 'CUSTOMER');
  assert.equal(updated.isActive, true);
  assert.equal('password' in updated, false);
  assert.deepEqual(db.getLastUpdateArgs().data, {
    name: 'Ada Updated',
    phone: '9988776655',
  });
});

test('/api/users/profile requires authentication and rejects unauthenticated callers cleanly', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/users', userRoutes);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const getUnauth = await fetch(`${baseUrl}/api/users/profile`);
    assert.equal(getUnauth.status, 401);

    const patchUnauth = await fetch(`${baseUrl}/api/users/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User' }),
    });
    assert.equal(patchUnauth.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../utils/jwt');
const { isUserLifecycleColumnsReady } = require('../utils/userLifecycle');

const SALT_ROUNDS = 12;

async function registerUser({ name, email, password, phone }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const columnsReady = await isUserLifecycleColumnsReady(prisma);
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
  const trimmedName = String(name).trim();
  const normalizedPhone = phone ? String(phone).trim() : null;
  const now = new Date();

  let user;
  if (columnsReady) {
    user = await prisma.user.create({
      data: {
        name: trimmedName,
        email: normalizedEmail,
        password: hashedPassword,
        phone: normalizedPhone,
        role: 'CUSTOMER',
        lastLoginAt: now,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
  } else {
    const newId = crypto.randomUUID();
    const rows = await prisma.$queryRaw`
      INSERT INTO "User" ("id", "name", "email", "password", "phone", "role", "createdAt", "updatedAt")
      VALUES (${newId}, ${trimmedName}, ${normalizedEmail}, ${hashedPassword}, ${normalizedPhone}, 'CUSTOMER'::"Role", ${now}, ${now})
      RETURNING "id", "name", "email", "phone", "role", "createdAt"
    `;
    user = rows[0];
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive !== undefined ? Boolean(user.isActive) : true,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
  };

  const token = signToken({ id: safeUser.id, email: safeUser.email, role: safeUser.role });
  return { user: safeUser, token };
}

async function loginUser({ email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const columnsReady = await isUserLifecycleColumnsReady(prisma);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      name: true,
      email: true,
      password: true,
      phone: true,
      role: true,
      createdAt: true,
      ...(columnsReady ? { isActive: true, lastLoginAt: true } : {}),
    },
  });
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (columnsReady && user.isActive === false) {
    throw new ApiError(403, 'Your account has been deactivated. Please contact support.');
  }

  let effectiveLastLoginAt = user.lastLoginAt || null;
  if (columnsReady) {
    const loginTimestamp = new Date();
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: loginTimestamp },
      select: { id: true },
    });
    effectiveLastLoginAt = loginTimestamp;
  }

  const token = signToken({ id: user.id, email: user.email, role: user.role });
  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive !== undefined ? Boolean(user.isActive) : true,
    lastLoginAt: effectiveLastLoginAt,
    createdAt: user.createdAt,
  };
  return { user: safeUser, token };
}

module.exports = { registerUser, loginUser };

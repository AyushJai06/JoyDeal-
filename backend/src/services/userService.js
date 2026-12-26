const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { isUserLifecycleColumnsReady } = require('../utils/userLifecycle');

function createUserService({ db = prisma, checkLifecycleColumns = isUserLifecycleColumnsReady } = {}) {
  function sanitizeProfileUser(user) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone ?? null,
      role: user.role,
      isActive: user.isActive !== undefined ? Boolean(user.isActive) : true,
      lastLoginAt: user.lastLoginAt || null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async function getUserProfile(userId) {
    const columnsReady = await checkLifecycleColumns(db);
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        ...(columnsReady ? { isActive: true, lastLoginAt: true } : {}),
      },
    });

    if (!user) {
      throw new ApiError(404, 'User profile not found.');
    }
    if (columnsReady && user.isActive === false) {
      throw new ApiError(403, 'Your account has been deactivated. Access denied.');
    }

    return sanitizeProfileUser(user);
  }

  async function updateUserProfile(userId, data = {}) {
    const columnsReady = await checkLifecycleColumns(db);
    const existing = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        ...(columnsReady ? { isActive: true } : {}),
      },
    });

    if (!existing) {
      throw new ApiError(404, 'User profile not found.');
    }
    if (columnsReady && existing.isActive === false) {
      throw new ApiError(403, 'Your account has been deactivated. Access denied.');
    }

    // Explicit allowlist ensures role, status, email, and password cannot be altered here.
    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(data, 'name')) {
      updateData.name = String(data.name).trim();
    }
    if (Object.prototype.hasOwnProperty.call(data, 'phone')) {
      const normalized =
        data.phone === null || String(data.phone).trim() === ''
          ? null
          : String(data.phone).trim().replace(/\s+/g, ' ');
      updateData.phone = normalized;
    }

    const updated = await db.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        ...(columnsReady ? { isActive: true, lastLoginAt: true } : {}),
      },
    });

    return sanitizeProfileUser(updated);
  }

  return {
    getUserProfile,
    updateUserProfile,
  };
}

module.exports = {
  ...createUserService(),
  createUserService,
};

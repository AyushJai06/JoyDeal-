const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/jwt');
const prisma = require('../config/prisma');
const { isUserLifecycleColumnsReady } = require('../utils/userLifecycle');

/**
 * Verifies a Bearer authorization header and returns the active user context.
 */
async function resolveAuthenticatedUser(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication token missing. Please log in.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(401, 'Authentication token missing. Please log in.');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    throw new ApiError(401, 'Invalid or expired authentication token.');
  }

  const columnsReady = await isUserLifecycleColumnsReady(prisma);
  const user = await prisma.user.findUnique({
    where: { id: decoded.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
      ...(columnsReady ? { isActive: true, lastLoginAt: true } : {}),
    },
  });

  if (!user) {
    throw new ApiError(401, 'User account no longer exists.');
  }

  if (columnsReady && user.isActive === false) {
    throw new ApiError(403, 'Your account has been deactivated. Access denied.');
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive !== undefined ? Boolean(user.isActive) : true,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
  };
}

const authenticate = asyncHandler(async (req, _res, next) => {
  req.user = await resolveAuthenticatedUser(req.headers.authorization);
  next();
});

/**
 * Populates req.user when a valid active Bearer token is supplied without rejecting anonymous visitors.
 */
const optionalAuthenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  try {
    req.user = await resolveAuthenticatedUser(authHeader);
  } catch (err) {
    if (err instanceof ApiError) {
      req.user = undefined;
      return next();
    }
    throw err;
  }

  return next();
});

const authorizeAdmin = (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }
  if (req.user.role !== 'ADMIN') {
    return next(new ApiError(403, 'Admin access required to perform this action.'));
  }
  return next();
};

module.exports = { authenticate, optionalAuthenticate, authorizeAdmin };

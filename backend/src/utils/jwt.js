const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

function signToken(payload) {
  if (!env.jwtSecret) {
    throw new ApiError(500, 'Server JWT_SECRET is not configured in environment variables.');
  }
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function verifyToken(token) {
  if (!env.jwtSecret) {
    throw new ApiError(500, 'Server JWT_SECRET is not configured in environment variables.');
  }
  return jwt.verify(token, env.jwtSecret);
}

module.exports = { signToken, verifyToken };

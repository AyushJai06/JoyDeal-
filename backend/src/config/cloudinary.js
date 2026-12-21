const { v2: cloudinary } = require('cloudinary');
const { env } = require('./env');
const ApiError = require('../utils/ApiError');

/**
 * Returns the configured Cloudinary v2 client or throws a clear 500 ApiError
 * when required server-side credentials are missing.
 */
function getConfiguredCloudinary() {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    throw new ApiError(
      500,
      'Cloudinary credentials are not configured on the server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
    );
  }

  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });

  return cloudinary;
}

module.exports = { getConfiguredCloudinary };

const { getConfiguredCloudinary } = require('../config/cloudinary');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

const CUSTOMIZATION_UPLOAD_FOLDER = 'joydeal/customizations';

/**
 * Streams an in-memory image buffer directly to Cloudinary and returns
 * the canonical URL and media metadata.
 */
function uploadProductImageBuffer(file, options = {}) {
  const cloudinary = getConfiguredCloudinary();
  const folder = String(options.folder || env.cloudinaryFolder).trim() || env.cloudinaryFolder;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        overwrite: false,
        unique_filename: true,
      },
      (error, result) => {
        if (error) {
          const message = error.message || 'Cloudinary image upload failed.';
          return reject(new ApiError(502, `Cloudinary upload failed: ${message}`));
        }
        if (!result || !result.secure_url) {
          return reject(new ApiError(502, 'Cloudinary did not return a valid image URL.'));
        }
        return resolve({
          imageUrl: result.secure_url,
          publicId: result.public_id || null,
          width: Number.isFinite(result.width) ? result.width : null,
          height: Number.isFinite(result.height) ? result.height : null,
          format: result.format || null,
          bytes: Number.isFinite(result.bytes) ? result.bytes : file.size || null,
        });
      }
    );

    stream.end(file.buffer);
  });
}

/**
 * Best-effort cleanup of Cloudinary image assets scoped to approved Joydeal folders.
 * Ignores null/empty values and non-matching prefixes for safety.
 */
async function deleteCloudinaryAssets(publicIds = []) {
  const allowedPrefixes = Array.from(
    new Set([
      `${env.cloudinaryFolder.replace(/\/+$/, '')}/`,
      `${CUSTOMIZATION_UPLOAD_FOLDER}/`,
    ])
  );

  const uniqueIds = Array.from(
    new Set(
      (publicIds || [])
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => id && allowedPrefixes.some((prefix) => id.startsWith(prefix)))
    )
  );

  if (uniqueIds.length === 0) {
    return { requested: 0, deleted: 0, failed: 0 };
  }

  // Only attempt Cloudinary API calls if credentials exist
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    return { requested: uniqueIds.length, deleted: 0, failed: uniqueIds.length };
  }

  const cloudinary = getConfiguredCloudinary();
  const settled = await Promise.allSettled(
    uniqueIds.map((publicId) =>
      cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true })
    )
  );

  let deleted = 0;
  let failed = 0;
  for (const item of settled) {
    if (item.status === 'fulfilled' && (item.value?.result === 'ok' || item.value?.result === 'not found')) {
      deleted += 1;
    } else {
      failed += 1;
    }
  }

  return { requested: uniqueIds.length, deleted, failed };
}

module.exports = {
  CUSTOMIZATION_UPLOAD_FOLDER,
  uploadProductImageBuffer,
  deleteCloudinaryAssets,
};

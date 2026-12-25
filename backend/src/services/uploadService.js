const { getConfiguredCloudinary } = require('../config/cloudinary');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');
const prisma = require('../config/prisma');
const {
  withCloudinaryAssetReferenceLock,
  isCloudinaryAssetReferenced,
} = require('./cloudinaryAssetReferences');
const { isDisplayPanelPublicId } = require('../config/displayPanel');

const DEFAULT_PRODUCT_FOLDER = 'joydeal/products';
const DEFAULT_CUSTOMIZATION_FOLDER = 'joydeal/customizations';

function normalizeFolder(folder, fallback) {
  const normalized = String(folder || '').trim().replace(/^\/+|\/+$/g, '');
  return normalized || fallback;
}

function isSafePublicIdInFolder(publicId, folder) {
  return (
    typeof publicId === 'string' &&
    publicId.startsWith(`${folder}/`) &&
    !publicId.includes('\\') &&
    !publicId.split('/').includes('..')
  );
}

/**
 * Resolves isolated Cloudinary folders for products, display panel, and customizations.
 * Production (joydeal/products) preserves legacy joydeal/customizations, while isolated
 * environments such as joydeal/preview automatically nest under <folder>/customizations.
 */
function resolveCloudinaryFolders({
  cloudinaryFolder = env.cloudinaryFolder,
  customizationFolder = process.env.CLOUDINARY_CUSTOMIZATION_FOLDER,
} = {}) {
  const productFolder = normalizeFolder(cloudinaryFolder, DEFAULT_PRODUCT_FOLDER);
  const displayPanelFolder = `${productFolder}/display-panel`;
  const customOverride = String(customizationFolder || '').trim();
  const resolvedCustomizationFolder = customOverride
    ? normalizeFolder(customOverride, DEFAULT_CUSTOMIZATION_FOLDER)
    : productFolder === DEFAULT_PRODUCT_FOLDER
      ? DEFAULT_CUSTOMIZATION_FOLDER
      : `${productFolder}/customizations`;

  return {
    PRODUCT_UPLOAD_FOLDER: productFolder,
    DISPLAY_PANEL_UPLOAD_FOLDER: displayPanelFolder,
    CUSTOMIZATION_UPLOAD_FOLDER: resolvedCustomizationFolder,
  };
}

function createCloudinaryScope({
  cloudinaryFolder = env.cloudinaryFolder,
  customizationFolder = process.env.CLOUDINARY_CUSTOMIZATION_FOLDER,
  displayPanelMatcher,
} = {}) {
  const folders = resolveCloudinaryFolders({ cloudinaryFolder, customizationFolder });
  const { PRODUCT_UPLOAD_FOLDER, DISPLAY_PANEL_UPLOAD_FOLDER, CUSTOMIZATION_UPLOAD_FOLDER } = folders;
  const matchesDisplayPanel =
    displayPanelMatcher ||
    ((publicId) => isSafePublicIdInFolder(publicId, DISPLAY_PANEL_UPLOAD_FOLDER));

  function isCustomizationPublicId(publicId) {
    return isSafePublicIdInFolder(publicId, CUSTOMIZATION_UPLOAD_FOLDER);
  }

  function isProductImagePublicId(publicId) {
    return (
      isSafePublicIdInFolder(publicId, PRODUCT_UPLOAD_FOLDER) &&
      !matchesDisplayPanel(publicId) &&
      !isCustomizationPublicId(publicId)
    );
  }

  function deleteProductCloudinaryAssets(publicIds = [], options = {}) {
    return deleteAssetsWithReferences(publicIds, isProductImagePublicId, options);
  }

  function deleteCustomizationCloudinaryAssets(publicIds = [], options = {}) {
    return deleteAssetsWithReferences(publicIds, isCustomizationPublicId, options);
  }

  function deleteDisplayPanelCloudinaryAssets(publicIds = [], options = {}) {
    return deleteAssetsWithReferences(publicIds, matchesDisplayPanel, options);
  }

  function deleteCloudinaryAssets(publicIds = [], options = {}) {
    return deleteProductCloudinaryAssets(publicIds, options);
  }

  return {
    ...folders,
    isProductImagePublicId,
    isCustomizationPublicId,
    deleteProductCloudinaryAssets,
    deleteCustomizationCloudinaryAssets,
    deleteDisplayPanelCloudinaryAssets,
    deleteCloudinaryAssets,
  };
}

const defaultScope = createCloudinaryScope({
  cloudinaryFolder: env.cloudinaryFolder,
  customizationFolder: process.env.CLOUDINARY_CUSTOMIZATION_FOLDER,
  displayPanelMatcher: isDisplayPanelPublicId,
});

const { CUSTOMIZATION_UPLOAD_FOLDER, PRODUCT_UPLOAD_FOLDER } = defaultScope;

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

/** Verifies an uploaded asset while its database reference lock is held. */
async function assertCloudinaryAssetExists(publicId) {
  if (!publicId) return;
  const cloudinary = getConfiguredCloudinary();
  try {
    const asset = await cloudinary.api.resource(publicId, { resource_type: 'image' });
    if (asset?.public_id !== publicId) throw new Error('Cloudinary asset id did not match.');
  } catch (error) {
    if (Number(error?.http_code || error?.statusCode) === 404) {
      throw new ApiError(400, 'The uploaded Cloudinary image was not found. Upload it again.');
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'Cloudinary image verification failed. Please retry.');
  }
}

async function destroyCloudinaryAsset(publicId, destroyAsset) {
  const destroy = destroyAsset || ((id) => {
    const cloudinary = getConfiguredCloudinary();
    return cloudinary.uploader.destroy(id, { resource_type: 'image', invalidate: true });
  });
  const result = await destroy(publicId);
  return result?.result === 'ok' || result?.result === 'not found';
}

async function deleteAssetsWithReferences(publicIds, isAllowed, { db = prisma, destroyAsset } = {}) {
  const uniqueIds = Array.from(
    new Set((Array.isArray(publicIds) ? publicIds : [])
      .map((id) => (typeof id === 'string' ? id.trim() : ''))
      .filter(isAllowed))
  );
  const summary = { requested: uniqueIds.length, deleted: 0, failed: 0, preserved: 0 };
  if (!uniqueIds.length) return summary;

  if (
    !destroyAsset &&
    (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret)
  ) {
    summary.failed = uniqueIds.length;
    return summary;
  }

  try {
    return await withCloudinaryAssetReferenceLock(db, uniqueIds, async (tx) => {
      for (const publicId of uniqueIds) {
        try {
          if (await isCloudinaryAssetReferenced(tx, publicId)) {
            summary.preserved += 1;
            continue;
          }
          if (await destroyCloudinaryAsset(publicId, destroyAsset)) summary.deleted += 1;
          else summary.failed += 1;
        } catch {
          // A lookup or Cloudinary error must preserve any potentially referenced asset.
          summary.failed += 1;
        }
      }
      return summary;
    });
  } catch {
    summary.failed += uniqueIds.length - summary.failed - summary.preserved;
    return summary;
  }
}

const {
  isProductImagePublicId,
  isCustomizationPublicId,
  deleteProductCloudinaryAssets,
  deleteCustomizationCloudinaryAssets,
  deleteDisplayPanelCloudinaryAssets,
  deleteCloudinaryAssets,
} = defaultScope;

module.exports = {
  CUSTOMIZATION_UPLOAD_FOLDER,
  PRODUCT_UPLOAD_FOLDER,
  resolveCloudinaryFolders,
  createCloudinaryScope,
  uploadProductImageBuffer,
  assertCloudinaryAssetExists,
  isProductImagePublicId,
  isCustomizationPublicId,
  deleteProductCloudinaryAssets,
  deleteCustomizationCloudinaryAssets,
  deleteDisplayPanelCloudinaryAssets,
  deleteCloudinaryAssets,
};

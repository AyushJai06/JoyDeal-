const prisma = require('../config/prisma');

// Cloudinary verification/deletion runs while the reference lock is held so a
// concurrent writer cannot create a dangling reference. Allow those external
// calls more than Prisma's 5s interactive-transaction default. Checkout's
// transaction settings are configured separately and are not affected here.
const CLOUDINARY_REFERENCE_TRANSACTION_OPTIONS = { maxWait: 10000, timeout: 25000 };

// PostgreSQL advisory locks serialize changes to each persisted Cloudinary
// reference with cleanup across all backend instances.
async function lockCloudinaryAssetReferences(tx, publicIds = []) {
  const ids = Array.from(new Set(publicIds.filter((id) => typeof id === 'string' && id.trim())))
    .map((id) => id.trim())
    .sort();
  for (const publicId of ids) {
    // pg_advisory_xact_lock returns PostgreSQL's void type. Prisma's $queryRaw
    // cannot deserialize that value, while $executeRaw safely runs the lock
    // statement without trying to map its result into a Prisma value.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${publicId}, 734219681::bigint))`;
  }
}

async function withCloudinaryAssetReferenceLock(db = prisma, publicIds = [], callback) {
  return db.$transaction(
    async (tx) => {
      await lockCloudinaryAssetReferences(tx, publicIds);
      return callback(tx);
    },
    CLOUDINARY_REFERENCE_TRANSACTION_OPTIONS
  );
}

async function isCloudinaryAssetReferenced(db, publicId) {
  const [
    productImages,
    displaySlides,
    customizations,
    orderSnapshots,
    orderProductImages,
    categoryThumbnails,
  ] = await Promise.all([
    db.productImage.count({ where: { publicId } }),
    db.displaySlide.count({ where: { publicId } }),
    db.customization.count({ where: { publicId } }),
    db.orderItem.count({
      where: { customizationSnapshot: { path: ['publicId'], equals: publicId } },
    }),
    // OrderItem stores a historical product image URL instead of its publicId.
    // A conservative substring check keeps those snapshots renderable as well.
    db.orderItem.count({ where: { imageUrl: { contains: publicId } } }),
    // Preserve Cloudinary thumbnails attached to Category cards.
    typeof db.category?.count === 'function'
      ? db.category.count({ where: { image: { contains: publicId } } })
      : 0,
  ]);

  return (
    productImages +
      displaySlides +
      customizations +
      orderSnapshots +
      orderProductImages +
      categoryThumbnails >
    0
  );
}

module.exports = {
  lockCloudinaryAssetReferences,
  withCloudinaryAssetReferenceLock,
  isCloudinaryAssetReferenced,
  CLOUDINARY_REFERENCE_TRANSACTION_OPTIONS,
};

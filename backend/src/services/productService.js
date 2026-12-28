const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');
const { parseProductIdsParam } = require('../validators/productValidator');
const {
  assertCloudinaryAssetExists,
  deleteProductCloudinaryAssets,
  deleteCustomizationCloudinaryAssets,
} = require('./uploadService');
const {
  lockCloudinaryAssetReferences,
  withCloudinaryAssetReferenceLock,
} = require('./cloudinaryAssetReferences');

const productInclude = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
  variants: { orderBy: { additionalPrice: 'asc' } },
};

const publicProductCardSelect = {
  id: true,
  slug: true,
  name: true,
  sku: true,
  price: true,
  discountPrice: true,
  stock: true,
  isActive: true,
  category: { select: { id: true, name: true, slug: true } },
  images: {
    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    take: 2,
    select: { id: true, imageUrl: true, altText: true, isPrimary: true, sortOrder: true },
  },
  variants: {
    orderBy: { additionalPrice: 'asc' },
    select: { id: true, name: true, value: true, additionalPrice: true, stock: true },
  },
};

function toOptionalInt(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : null;
}

function toOptionalString(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes product image payloads into deterministic sort order and ensures
 * exactly one image is marked primary whenever at least one image exists.
 */
function normalizeProductImages(images = []) {
  if (!Array.isArray(images) || images.length === 0) {
    return [];
  }

  const flaggedPrimaryIndex = images.findIndex((img) => Boolean(img?.isPrimary));
  const primaryIndex = flaggedPrimaryIndex >= 0 ? flaggedPrimaryIndex : 0;

  return images.map((img, index) => ({
    id: typeof img.id === 'string' && img.id.trim() ? img.id.trim() : undefined,
    imageUrl: String(img.imageUrl).trim(),
    publicId: toOptionalString(img.publicId),
    altText: toOptionalString(img.altText),
    width: toOptionalInt(img.width),
    height: toOptionalInt(img.height),
    format: toOptionalString(img.format)?.toLowerCase() || null,
    bytes: toOptionalInt(img.bytes),
    sortOrder: index,
    isPrimary: index === primaryIndex,
  }));
}

function createProductService({ db = prisma } = {}) {
  async function listProducts(query = {}) {
    const {
      category,
      ids,
      search,
      minPrice,
      maxPrice,
      isActive,
      sort = 'newest',
      includeInactive = false,
      page = 1,
      limit = 20,
    } = query;

    const parsedIds = parseProductIdsParam(ids);
    if (parsedIds.error) {
      throw new ApiError(400, parsedIds.error);
    }

    const pageNum = parsedIds.provided ? 1 : Math.max(1, Number(page) || 1);
    const take = parsedIds.provided
      ? parsedIds.ids.length
      : Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (pageNum - 1) * take;

    const where = {};
    if (parsedIds.provided) {
      where.id = { in: parsedIds.ids };
    }
    if (!includeInactive) {
      where.isActive = true;
      where.category = {
        isActive: true,
        ...(category
          ? { OR: [{ slug: String(category) }, { id: String(category) }] }
          : {}),
      };
    } else {
      if (category) {
        where.category = {
          OR: [{ slug: String(category) }, { id: String(category) }],
        };
      }
      if (isActive !== undefined && isActive !== '') {
        const normalizedStatus = String(isActive).trim().toLowerCase();
        if (normalizedStatus === 'true' || normalizedStatus === 'active') {
          where.isActive = true;
        } else if (
          normalizedStatus === 'false' ||
          normalizedStatus === 'hidden' ||
          normalizedStatus === 'inactive'
        ) {
          where.isActive = false;
        }
      }
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (minPrice !== undefined && minPrice !== '') {
      where.price = { ...(where.price || {}), gte: Number(minPrice) };
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      where.price = { ...(where.price || {}), lte: Number(maxPrice) };
    }

    let orderBy = { createdAt: 'desc' };
    if (sort === 'price_asc') orderBy = { price: 'asc' };
    if (sort === 'price_desc') orderBy = { price: 'desc' };
    if (sort === 'name_asc') orderBy = { name: 'asc' };

    if (parsedIds.provided && !includeInactive) {
      const items = await db.product.findMany({
        where,
        select: publicProductCardSelect,
        orderBy,
        take,
      });
      return {
        items,
        pagination: {
          page: 1,
          limit: take,
          total: items.length,
          totalPages: 1,
        },
      };
    }

    const listQuery = includeInactive
      ? { where, include: productInclude, orderBy, skip, take }
      : { where, select: publicProductCardSelect, orderBy, skip, take };

    const [items, total] = await Promise.all([
      db.product.findMany(listQuery),
      db.product.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: pageNum,
        limit: take,
        total,
        totalPages: Math.ceil(total / take) || 1,
      },
    };
  }

  async function getProductBySlugOrId(identifier, { includeInactive = false } = {}) {
    const product = await db.product.findFirst({
      where: {
        OR: [{ id: identifier }, { slug: identifier }],
        ...(includeInactive ? {} : { isActive: true, category: { isActive: true } }),
      },
      include: productInclude,
    });
    if (!product) throw new ApiError(404, 'Product not found.');
    return product;
  }

  async function createProduct(data) {
    const category = await db.category.findUnique({ where: { id: data.categoryId } });
    if (!category) throw new ApiError(400, 'Selected category does not exist.');

    const baseSlug = data.slug ? slugify(data.slug) : slugify(data.name);
    const existingSlug = await db.product.findUnique({ where: { slug: baseSlug } });
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const normalizedImages = normalizeProductImages(data.images);

    return withCloudinaryAssetReferenceLock(
      db,
      normalizedImages.map((image) => image.publicId).filter(Boolean),
      async (tx) => {
        for (const publicId of new Set(normalizedImages.map((image) => image.publicId).filter(Boolean))) {
          await assertCloudinaryAssetExists(publicId);
        }
        return tx.product.create({
          data: {
            name: String(data.name).trim(),
            slug,
            description: String(data.description).trim(),
            price: Number(data.price),
            discountPrice:
              data.discountPrice !== undefined && data.discountPrice !== null && data.discountPrice !== ''
                ? Number(data.discountPrice)
                : null,
            sku: String(data.sku).trim().toUpperCase(),
            stock: Number(data.stock ?? 0),
            categoryId: data.categoryId,
            isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
            images:
              normalizedImages.length > 0
                ? {
                    create: normalizedImages.map(({ id: _ignoredId, ...img }) => img),
                  }
                : undefined,
            variants:
              Array.isArray(data.variants) && data.variants.length > 0
                ? {
                    create: data.variants.map((v) => ({
                      name: String(v.name).trim(),
                      value: String(v.value).trim(),
                      additionalPrice: Number(v.additionalPrice ?? 0),
                      stock: Number(v.stock ?? 0),
                    })),
                  }
                : undefined,
          },
          include: productInclude,
        });
      }
    );
  }

  async function updateProduct(id, data) {
    const { updatedProduct, stalePublicIds } = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
      const existing = await tx.product.findUnique({
        where: { id },
        include: { images: { select: { id: true, publicId: true } } },
      });
      if (!existing) throw new ApiError(404, 'Product not found.');

      const payload = {};
      if (data.name !== undefined) payload.name = String(data.name).trim();
      if (data.slug !== undefined) payload.slug = slugify(data.slug);
      if (data.description !== undefined) payload.description = String(data.description).trim();
      if (data.price !== undefined) payload.price = Number(data.price);
      if (data.discountPrice !== undefined) {
        payload.discountPrice =
          data.discountPrice === null || data.discountPrice === '' ? null : Number(data.discountPrice);
      }
      if (data.sku !== undefined) payload.sku = String(data.sku).trim().toUpperCase();
      if (data.stock !== undefined) payload.stock = Number(data.stock);
      if (data.categoryId !== undefined) {
        if (data.categoryId !== existing.categoryId) {
          const category = await tx.category.findUnique({ where: { id: data.categoryId } });
          if (!category) throw new ApiError(400, 'Selected category does not exist.');
        }
        payload.categoryId = data.categoryId;
      }
      if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);

      const nextPrice = payload.price !== undefined ? payload.price : Number(existing.price);
      const nextDiscount =
        payload.discountPrice !== undefined
          ? payload.discountPrice
          : existing.discountPrice !== null
            ? Number(existing.discountPrice)
            : null;
      if (nextDiscount !== null && nextDiscount >= nextPrice) {
        throw new ApiError(400, 'Discount price must be less than regular price.');
      }

      if (data.images === undefined) {
        return {
          updatedProduct: await tx.product.update({
            where: { id },
            data: payload,
            include: productInclude,
          }),
          stalePublicIds: [],
        };
      }

      const incomingImages = normalizeProductImages(data.images);
      const existingById = new Map(existing.images.map((img) => [img.id, img]));
      await lockCloudinaryAssetReferences(tx, [
        ...existing.images.map((image) => image.publicId),
        ...incomingImages.map((image) => image.publicId),
      ]);
      const newPublicIds = incomingImages
        .filter((image) => {
          if (!image.publicId) return false;
          const previous = image.id ? existingById.get(image.id) : null;
          return !previous || previous.publicId !== image.publicId;
        })
        .map((image) => image.publicId);
      for (const publicId of new Set(newPublicIds)) {
        await assertCloudinaryAssetExists(publicId);
      }
      const retainedIds = [];
      const staleIds = [];

      for (const img of incomingImages) {
        if (img.id && existingById.has(img.id)) {
          retainedIds.push(img.id);
          const prev = existingById.get(img.id);
          if (prev.publicId && prev.publicId !== img.publicId) staleIds.push(prev.publicId);
        }
      }

      for (const prev of existing.images) {
        if (!retainedIds.includes(prev.id) && prev.publicId) staleIds.push(prev.publicId);
      }

      await tx.product.update({
        where: { id },
        data: payload,
      });

      await tx.productImage.deleteMany({
        where:
          retainedIds.length > 0 ? { productId: id, id: { notIn: retainedIds } } : { productId: id },
      });

      for (const img of incomingImages) {
        const { id: imgId, ...imgFields } = img;
        if (imgId && existingById.has(imgId)) {
          await tx.productImage.update({
            where: { id: imgId },
            data: imgFields,
          });
        } else {
          await tx.productImage.create({
            data: { productId: id, ...imgFields },
          });
        }
      }

      return {
        updatedProduct: await tx.product.findUnique({
          where: { id },
          include: productInclude,
        }),
        stalePublicIds: staleIds,
      };
    }, { maxWait: 10000, timeout: 25000 });

    let cloudinaryCleanup = { requested: 0, deleted: 0, failed: 0, preserved: 0 };
    if (stalePublicIds.length > 0) {
      cloudinaryCleanup = await deleteProductCloudinaryAssets(stalePublicIds);
    }

    return { ...updatedProduct, cloudinaryCleanup };
  }

  async function deleteProduct(id) {
    const publicIds = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
      const existing = await tx.product.findUnique({
        where: { id },
        include: {
          images: { select: { publicId: true } },
          customizations: { select: { publicId: true } },
        },
      });
      if (!existing) throw new ApiError(404, 'Product not found.');

      await lockCloudinaryAssetReferences(tx, [
        ...existing.images.map((image) => image.publicId),
        ...existing.customizations.map((item) => item.publicId),
      ]);

      await tx.product.delete({ where: { id } });
      return {
        productImages: existing.images.map((image) => image.publicId).filter(Boolean),
        customizations: existing.customizations.map((item) => item.publicId).filter(Boolean),
      };
    });

    const productCleanup = await deleteProductCloudinaryAssets(publicIds.productImages);
    const customizationCleanup = await deleteCustomizationCloudinaryAssets(publicIds.customizations);
    return {
      deleted: true,
      cloudinaryCleanup: {
        requested: productCleanup.requested + customizationCleanup.requested,
        deleted: productCleanup.deleted + customizationCleanup.deleted,
        failed: productCleanup.failed + customizationCleanup.failed,
        preserved: productCleanup.preserved + customizationCleanup.preserved,
      },
    };
  }

  return {
    listProducts,
    getProductBySlugOrId,
    createProduct,
    updateProduct,
    deleteProduct,
  };
}

const defaultProductService = createProductService();

module.exports = {
  ...defaultProductService,
  createProductService,
};

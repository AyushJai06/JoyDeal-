const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');
const { deleteCloudinaryAssets } = require('./uploadService');

const productInclude = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
  variants: { orderBy: { additionalPrice: 'asc' } },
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

async function listProducts(query = {}) {
  const {
    category,
    search,
    minPrice,
    maxPrice,
    sort = 'newest',
    includeInactive = false,
    page = 1,
    limit = 20,
  } = query;

  const pageNum = Math.max(1, Number(page) || 1);
  const take = Math.min(50, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * take;

  const where = {};
  if (!includeInactive) where.isActive = true;

  if (category) {
    where.category = {
      OR: [{ slug: String(category) }, { id: String(category) }],
    };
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

  const [items, total] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude, orderBy, skip, take }),
    prisma.product.count({ where }),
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
  const product = await prisma.product.findFirst({
    where: {
      OR: [{ id: identifier }, { slug: identifier }],
      ...(includeInactive ? {} : { isActive: true }),
    },
    include: productInclude,
  });
  if (!product) throw new ApiError(404, 'Product not found.');
  return product;
}

async function createProduct(data) {
  const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
  if (!category) throw new ApiError(400, 'Selected category does not exist.');

  const baseSlug = data.slug ? slugify(data.slug) : slugify(data.name);
  const existingSlug = await prisma.product.findUnique({ where: { slug: baseSlug } });
  const slug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  const normalizedImages = normalizeProductImages(data.images);

  return prisma.product.create({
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

async function updateProduct(id, data) {
  const existing = await prisma.product.findUnique({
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
      const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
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
    return prisma.product.update({
      where: { id },
      data: payload,
      include: productInclude,
    });
  }

  const incomingImages = normalizeProductImages(data.images);
  const existingById = new Map(existing.images.map((img) => [img.id, img]));
  const retainedIds = [];
  const stalePublicIds = [];

  for (const img of incomingImages) {
    if (img.id && existingById.has(img.id)) {
      retainedIds.push(img.id);
      const prev = existingById.get(img.id);
      if (prev.publicId && prev.publicId !== img.publicId) {
        stalePublicIds.push(prev.publicId);
      }
    }
  }

  for (const prev of existing.images) {
    if (!retainedIds.includes(prev.id) && prev.publicId) {
      stalePublicIds.push(prev.publicId);
    }
  }

  const updatedProduct = await prisma.$transaction(async (tx) => {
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

    return tx.product.findUnique({
      where: { id },
      include: productInclude,
    });
  });

  if (stalePublicIds.length > 0) {
    await deleteCloudinaryAssets(stalePublicIds).catch(() => {});
  }

  return updatedProduct;
}

async function deleteProduct(id) {
  const existing = await prisma.product.findUnique({
    where: { id },
    include: { images: { select: { publicId: true } } },
  });
  if (!existing) throw new ApiError(404, 'Product not found.');

  await prisma.product.delete({ where: { id } });

  const publicIds = existing.images.map((img) => img.publicId).filter(Boolean);
  if (publicIds.length > 0) {
    await deleteCloudinaryAssets(publicIds).catch(() => {});
  }

  return { deleted: true };
}

module.exports = {
  listProducts,
  getProductBySlugOrId,
  createProduct,
  updateProduct,
  deleteProduct,
};

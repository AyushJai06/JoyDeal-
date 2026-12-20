const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');

const productInclude = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { isPrimary: 'desc' } },
  variants: { orderBy: { additionalPrice: 'asc' } },
};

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
        Array.isArray(data.images) && data.images.length > 0
          ? {
              create: data.images.map((img, index) => ({
                imageUrl: String(img.imageUrl).trim(),
                isPrimary: img.isPrimary !== undefined ? Boolean(img.isPrimary) : index === 0,
              })),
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
  if (data.categoryId !== undefined) payload.categoryId = data.categoryId;
  if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);

  return prisma.product.update({
    where: { id },
    data: payload,
    include: productInclude,
  });
}

async function deleteProduct(id) {
  await prisma.product.delete({ where: { id } });
  return { deleted: true };
}

module.exports = {
  listProducts,
  getProductBySlugOrId,
  createProduct,
  updateProduct,
  deleteProduct,
};

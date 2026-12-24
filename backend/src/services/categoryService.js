const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');

async function listCategories({ includeInactive = false } = {}) {
  return prisma.category.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: { products: includeInactive ? true : { where: { isActive: true } } },
      },
    },
  });
}

async function getCategoryBySlugOrId(identifier) {
  const category = await prisma.category.findFirst({
    where: {
      OR: [{ id: identifier }, { slug: identifier }],
    },
    include: {
      _count: { select: { products: { where: { isActive: true } } } },
    },
  });
  if (!category) throw new ApiError(404, 'Category not found.');
  return category;
}

async function createCategory(data) {
  const slug = data.slug ? slugify(data.slug) : slugify(data.name);
  return prisma.category.create({
    data: {
      name: String(data.name).trim(),
      slug,
      description: data.description ? String(data.description).trim() : null,
      image: data.image ? String(data.image).trim() : null,
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
    },
  });
}

async function updateCategory(id, data) {
  const payload = {};
  if (data.name !== undefined) payload.name = String(data.name).trim();
  if (data.slug !== undefined) payload.slug = slugify(data.slug);
  else if (data.name !== undefined) payload.slug = slugify(data.name);
  if (data.description !== undefined) payload.description = data.description ? String(data.description).trim() : null;
  if (data.image !== undefined) payload.image = data.image ? String(data.image).trim() : null;
  if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);

  return prisma.category.update({
    where: { id },
    data: payload,
  });
}

async function deleteCategory(id) {
  const productCount = await prisma.product.count({ where: { categoryId: id } });
  if (productCount > 0) {
    throw new ApiError(
      400,
      `Cannot delete category with ${productCount} assigned product(s). Reassign or delete them first.`
    );
  }
  await prisma.category.delete({ where: { id } });
  return { deleted: true };
}

module.exports = {
  listCategories,
  getCategoryBySlugOrId,
  createCategory,
  updateCategory,
  deleteCategory,
};

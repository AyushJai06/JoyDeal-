const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');

function createCategoryService({ db = prisma } = {}) {
  async function listCategories({ includeInactive = false } = {}) {
    return db.category.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { products: includeInactive ? true : { where: { isActive: true } } },
        },
      },
    });
  }

  async function getCategoryBySlugOrId(identifier, { includeInactive = false } = {}) {
    const category = await db.category.findFirst({
      where: {
        OR: [{ id: identifier }, { slug: identifier }],
        ...(includeInactive ? {} : { isActive: true }),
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
    return db.category.create({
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

    return db.category.update({
      where: { id },
      data: payload,
    });
  }

  async function deleteCategory(id) {
    const productCount = await db.product.count({ where: { categoryId: id } });
    if (productCount > 0) {
      throw new ApiError(
        400,
        `Cannot delete category with ${productCount} assigned product(s). Reassign or delete them first.`
      );
    }
    await db.category.delete({ where: { id } });
    return { deleted: true };
  }

  return { listCategories, getCategoryBySlugOrId, createCategory, updateCategory, deleteCategory };
}

module.exports = { ...createCategoryService(), createCategoryService };

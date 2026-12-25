const test = require('node:test');
const assert = require('node:assert/strict');
const { createCategoryService } = require('../src/services/categoryService');

function createCategoryDb() {
  const rows = [
    { id: 'cat-active', slug: 'active', name: 'Active', isActive: true },
    { id: 'cat-hidden', slug: 'hidden', name: 'Hidden', isActive: false },
  ];
  const db = {
    rows,
    category: {
      async findMany({ where }) {
        return rows.filter((category) => where.isActive === undefined || category.isActive);
      },
      async findFirst({ where }) {
        return rows.find((category) => {
          const matchesIdOrSlug = where.OR.some(
            (condition) => category.id === condition.id || category.slug === condition.slug
          );
          return matchesIdOrSlug && (where.isActive === undefined || category.isActive);
        }) || null;
      },
      async update({ where, data }) {
        const category = rows.find((item) => item.id === where.id);
        Object.assign(category, data);
        return category;
      },
    },
    product: { async count() { return 0; } },
  };
  return db;
}

test('public category detail returns 404 for an inactive category', async () => {
  const service = createCategoryService({ db: createCategoryDb() });

  await assert.rejects(
    service.getCategoryBySlugOrId('hidden'),
    (error) => error.statusCode === 404
  );
});

test('public category lists include only active categories', async () => {
  const service = createCategoryService({ db: createCategoryDb() });

  const categories = await service.listCategories();
  assert.deepEqual(categories.map((category) => category.slug), ['active']);
});

test('admin category management can list and update inactive categories', async () => {
  const service = createCategoryService({ db: createCategoryDb() });

  const categories = await service.listCategories({ includeInactive: true });
  assert.deepEqual(categories.map((category) => category.slug), ['active', 'hidden']);

  const updated = await service.updateCategory('cat-hidden', { name: 'Hidden Updated' });
  assert.equal(updated.name, 'Hidden Updated');
  assert.equal(updated.isActive, false);
});

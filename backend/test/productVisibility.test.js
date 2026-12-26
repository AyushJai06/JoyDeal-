const test = require('node:test');
const assert = require('node:assert/strict');
const { createProductService } = require('../src/services/productService');

function matchesCategoryCondition(category, cond = {}) {
  if (!category) return false;
  if (cond.isActive !== undefined && category.isActive !== cond.isActive) {
    return false;
  }
  if (Array.isArray(cond.OR)) {
    const matchesOr = cond.OR.some(
      (clause) =>
        (clause.id && category.id === clause.id) ||
        (clause.slug && category.slug === clause.slug)
    );
    if (!matchesOr) return false;
  }
  return true;
}

function createProductDb() {
  const categories = {
    'cat-active': { id: 'cat-active', slug: 'active-frames', name: 'Active Frames', isActive: true },
    'cat-hidden': { id: 'cat-hidden', slug: 'hidden-banners', name: 'Hidden Banners', isActive: false },
  };
  const products = [
    {
      id: 'prod-visible',
      slug: 'visible-oak-frame',
      name: 'Visible Oak Frame',
      sku: 'JD-ACT-001',
      price: 1299,
      discountPrice: null,
      stock: 12,
      isActive: true,
      categoryId: 'cat-active',
      category: categories['cat-active'],
      images: [],
      variants: [],
      createdAt: new Date('2026-12-20T10:00:00Z'),
    },
    {
      id: 'prod-hidden-cat',
      slug: 'active-product-hidden-category',
      name: 'Active Product In Hidden Category',
      sku: 'JD-HID-001',
      price: 999,
      discountPrice: null,
      stock: 8,
      isActive: true,
      categoryId: 'cat-hidden',
      category: categories['cat-hidden'],
      images: [],
      variants: [],
      createdAt: new Date('2026-12-21T10:00:00Z'),
    },
    {
      id: 'prod-inactive',
      slug: 'inactive-product-active-category',
      name: 'Inactive Product In Active Category',
      sku: 'JD-INA-001',
      price: 1499,
      discountPrice: null,
      stock: 5,
      isActive: false,
      categoryId: 'cat-active',
      category: categories['cat-active'],
      images: [],
      variants: [],
      createdAt: new Date('2026-12-22T10:00:00Z'),
    },
  ];

  function matchesWhere(product, where = {}) {
    if (where.isActive !== undefined && product.isActive !== where.isActive) {
      return false;
    }
    if (where.category && !matchesCategoryCondition(product.category, where.category)) {
      return false;
    }
    if (Array.isArray(where.OR)) {
      const matchesOr = where.OR.some((clause) => {
        if (clause.id && product.id === clause.id) return true;
        if (clause.slug && product.slug === clause.slug) return true;
        for (const field of ['name', 'description', 'sku']) {
          if (clause[field]?.contains) {
            const needle = String(clause[field].contains).toLowerCase();
            if (String(product[field] || '').toLowerCase().includes(needle)) return true;
          }
        }
        return false;
      });
      if (!matchesOr) return false;
    }
    return true;
  }

  return {
    product: {
      async findMany({ where = {} }) {
        return products.filter((item) => matchesWhere(item, where));
      },
      async count({ where = {} }) {
        return products.filter((item) => matchesWhere(item, where)).length;
      },
      async findFirst({ where = {} }) {
        return products.find((item) => matchesWhere(item, where)) || null;
      },
    },
  };
}

test('public product listing excludes products belonging to inactive categories', async () => {
  const service = createProductService({ db: createProductDb() });

  const result = await service.listProducts();
  assert.deepEqual(
    result.items.map((item) => item.slug),
    ['visible-oak-frame']
  );
  assert.equal(result.pagination.total, 1);
});

test('public product listing by inactive category slug or id returns zero products while active filter works', async () => {
  const service = createProductService({ db: createProductDb() });

  const byHiddenSlug = await service.listProducts({ category: 'hidden-banners' });
  assert.equal(byHiddenSlug.items.length, 0);
  assert.equal(byHiddenSlug.pagination.total, 0);

  const byHiddenId = await service.listProducts({ category: 'cat-hidden' });
  assert.equal(byHiddenId.items.length, 0);

  const byActiveSlug = await service.listProducts({ category: 'active-frames' });
  assert.deepEqual(
    byActiveSlug.items.map((item) => item.slug),
    ['visible-oak-frame']
  );

  const byActiveId = await service.listProducts({ category: 'cat-active' });
  assert.deepEqual(
    byActiveId.items.map((item) => item.slug),
    ['visible-oak-frame']
  );
});

test('direct product URL returns 404 when category is inactive and succeeds when active', async () => {
  const service = createProductService({ db: createProductDb() });

  await assert.rejects(
    service.getProductBySlugOrId('active-product-hidden-category'),
    (error) => error.statusCode === 404
  );

  await assert.rejects(
    service.getProductBySlugOrId('prod-hidden-cat'),
    (error) => error.statusCode === 404
  );

  const visible = await service.getProductBySlugOrId('visible-oak-frame');
  assert.equal(visible.id, 'prod-visible');
});

test('admin listing with includeInactive=true preserves products across active and inactive categories', async () => {
  const service = createProductService({ db: createProductDb() });

  const allAdmin = await service.listProducts({ includeInactive: true });
  assert.deepEqual(
    allAdmin.items.map((item) => item.id),
    ['prod-visible', 'prod-hidden-cat', 'prod-inactive']
  );

  const adminHiddenCat = await service.listProducts({
    includeInactive: true,
    category: 'hidden-banners',
  });
  assert.deepEqual(
    adminHiddenCat.items.map((item) => item.id),
    ['prod-hidden-cat']
  );

  const adminBySku = await service.listProducts({
    includeInactive: true,
    search: 'JD-INA-001',
  });
  assert.deepEqual(
    adminBySku.items.map((item) => item.id),
    ['prod-inactive']
  );

  const adminOnlyActive = await service.listProducts({
    includeInactive: true,
    isActive: 'true',
  });
  assert.deepEqual(
    adminOnlyActive.items.map((item) => item.id),
    ['prod-visible', 'prod-hidden-cat']
  );

  const adminOnlyHidden = await service.listProducts({
    includeInactive: true,
    isActive: 'false',
  });
  assert.deepEqual(
    adminOnlyHidden.items.map((item) => item.id),
    ['prod-inactive']
  );
});

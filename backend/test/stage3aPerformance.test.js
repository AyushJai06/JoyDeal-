const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const prisma = require('../src/config/prisma');
const app = require('../src/app');
const { signToken } = require('../src/utils/jwt');
const { applyPublicEdgeCacheHeaders } = require('../src/utils/cacheHeaders');
const { createProductService } = require('../src/services/productService');

function projectSelect(row, select) {
  if (!select) return { ...row };
  const out = {};
  for (const [key, spec] of Object.entries(select)) {
    if (!spec) continue;
    const val = row[key];
    if (spec === true) {
      out[key] = val;
    } else if (Array.isArray(val) && spec.select) {
      const sliced = typeof spec.take === 'number' ? val.slice(0, spec.take) : val;
      out[key] = sliced.map((entry) => projectSelect(entry, spec.select));
    } else if (val && typeof val === 'object' && spec.select) {
      out[key] = projectSelect(val, spec.select);
    }
  }
  return out;
}

test('applyPublicEdgeCacheHeaders sets CDN cache headers only on anonymous 200 responses', () => {
  const makeMockRes = (statusCode) => {
    const headers = {};
    const varied = [];
    return {
      statusCode,
      headers,
      varied,
      vary(field) {
        varied.push(field);
      },
      setHeader(name, value) {
        headers[name.toLowerCase()] = value;
      },
    };
  };

  const okRes = makeMockRes(200);
  assert.equal(applyPublicEdgeCacheHeaders({ headers: {} }, okRes), true);
  assert.equal(okRes.headers['cache-control'], 'public, max-age=0, must-revalidate');
  assert.equal(
    okRes.headers['cdn-cache-control'],
    'public, s-maxage=30, stale-while-revalidate=120'
  );
  assert.deepEqual(okRes.varied, ['Origin', 'Authorization']);

  const authRes = makeMockRes(200);
  assert.equal(
    applyPublicEdgeCacheHeaders({ headers: { authorization: 'Bearer tok' } }, authRes),
    false
  );
  assert.equal(authRes.headers['cache-control'], 'private, no-store');
  assert.equal(authRes.headers['cdn-cache-control'], undefined);

  const errRes = makeMockRes(500);
  assert.equal(applyPublicEdgeCacheHeaders({ headers: {} }, errRes), false);
  assert.equal(errRes.headers['cache-control'], 'private, no-store');
  assert.equal(errRes.headers['cdn-cache-control'], undefined);
});

test('createProductService uses lean projection for public listProducts while keeping full detail and admin payloads', async () => {
  const capturedQueries = [];
  const fullProduct = {
    id: 'prod-1',
    slug: 'walnut-quote-frame',
    name: 'Walnut Quote Frame',
    description: 'Long markdown description only needed on PDP.',
    sku: 'JD-WQF-01',
    price: 999,
    discountPrice: 799,
    stock: 10,
    isActive: true,
    categoryId: 'cat-1',
    category: { id: 'cat-1', name: 'Motivational Frames', slug: 'motivational-frames' },
    images: [
      { id: 'img-1', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/1.jpg', publicId: 'joydeal/p1', altText: 'Primary', isPrimary: true, sortOrder: 0, width: 1200, height: 1500, bytes: 120000 },
      { id: 'img-2', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/2.jpg', publicId: 'joydeal/p2', altText: 'Hover', isPrimary: false, sortOrder: 1, width: 1200, height: 1500, bytes: 110000 },
      { id: 'img-3', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/3.jpg', publicId: 'joydeal/p3', altText: 'Gallery 3', isPrimary: false, sortOrder: 2, width: 1200, height: 1500, bytes: 105000 },
    ],
    variants: [{ id: 'var-1', name: 'Size', value: 'A4', additionalPrice: 0, stock: 10 }],
  };

  const mockDb = {
    product: {
      async findMany(args) {
        capturedQueries.push({ op: 'findMany', args });
        return [args.select ? projectSelect(fullProduct, args.select) : fullProduct];
      },
      async count() {
        return 1;
      },
      async findFirst(args) {
        capturedQueries.push({ op: 'findFirst', args });
        return fullProduct;
      },
    },
  };

  const svc = createProductService({ db: mockDb });

  // Public list excludes description & publicId and limits card images to 2
  const pubList = await svc.listProducts({ limit: 12 });
  assert.equal(pubList.items.length, 1);
  assert.equal('description' in pubList.items[0], false);
  assert.equal(pubList.items[0].images.length, 2);
  assert.equal('publicId' in pubList.items[0].images[0], false);
  assert.equal('width' in pubList.items[0].images[0], false);
  assert.equal(pubList.items[0].price, 999);
  assert.equal(pubList.items[0].discountPrice, 799);
  assert.equal(pubList.items[0].stock, 10);
  assert.equal(pubList.items[0].slug, 'walnut-quote-frame');
  assert.equal(pubList.items[0].category.slug, 'motivational-frames');
  assert.equal(pubList.items[0].variants.length, 1);

  // Admin includeInactive retains full description and all 3 images with publicId
  const adminList = await svc.listProducts({ includeInactive: true });
  assert.equal(adminList.items[0].description, fullProduct.description);
  assert.equal(adminList.items[0].images.length, 3);
  assert.equal(adminList.items[0].images[0].publicId, 'joydeal/p1');

  // Product detail keeps full description and all images
  const detail = await svc.getProductBySlugOrId('walnut-quote-frame');
  assert.equal(detail.description, fullProduct.description);
  assert.equal(detail.images.length, 3);
});

test('Public GET routes apply edge caching anonymously, skip cache on Authorization or ?ids=, and preserve CORS', async () => {
  const fullProduct = {
    id: 'prod-1',
    slug: 'minimalist-oak-frame',
    name: 'Minimalist Oak Frame',
    description: '### Detailed studio notes\nShould not appear in public list.',
    sku: 'JD-MOF-01',
    price: '899.00',
    discountPrice: '699.00',
    stock: 7,
    isActive: true,
    category: { id: 'cat-1', name: 'Minimalist Frames', slug: 'minimalist-frames' },
    images: [
      { id: 'img-1', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg', publicId: 'joydeal/a', altText: 'Front', isPrimary: true, sortOrder: 0, width: 1000, height: 1250, bytes: 98000 },
      { id: 'img-2', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/b.jpg', publicId: 'joydeal/b', altText: 'Side', isPrimary: false, sortOrder: 1, width: 1000, height: 1250, bytes: 95000 },
      { id: 'img-3', imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/c.jpg', publicId: 'joydeal/c', altText: 'Back', isPrimary: false, sortOrder: 2, width: 1000, height: 1250, bytes: 94000 },
    ],
    variants: [{ id: 'v-1', name: 'Size', value: 'A4', additionalPrice: '0', stock: 7 }],
  };

  const originals = {
    catFindMany: prisma.category.findMany,
    prodFindMany: prisma.product.findMany,
    prodCount: prisma.product.count,
    prodFindFirst: prisma.product.findFirst,
    slideFindMany: prisma.displaySlide.findMany,
    userFindUnique: prisma.user.findUnique,
  };

  prisma.category.findMany = async () => [
    { id: 'cat-1', name: 'Minimalist Frames', slug: 'minimalist-frames', isActive: true, _count: { products: 1 } },
  ];
  prisma.product.findMany = async (args) => [
    args?.select ? projectSelect(fullProduct, args.select) : fullProduct,
  ];
  prisma.product.count = async () => 1;
  prisma.product.findFirst = async () => fullProduct;
  prisma.displaySlide.findMany = async () => [];
  prisma.user.findUnique = async ({ where }) => {
    if (where?.id === 'admin-1') {
      return {
        id: 'admin-1',
        name: 'Admin User',
        email: 'admin@example.com',
        phone: null,
        role: 'ADMIN',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
      };
    }
    return null;
  };

  const adminToken = signToken({ id: 'admin-1', role: 'ADMIN' });
  const server = http.createServer(app);

  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}/api`;
    const originHeader = { Origin: 'http://localhost:5173' };

    // 1. Anonymous /categories -> CDN cached + CORS preserved
    const catAnon = await fetch(`${base}/categories`, { headers: originHeader });
    assert.equal(catAnon.status, 200);
    assert.equal(catAnon.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(catAnon.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    assert.equal(catAnon.headers.get('cdn-cache-control'), 'public, s-maxage=30, stale-while-revalidate=120');
    assert.match(catAnon.headers.get('vary') || '', /Origin/i);
    assert.match(catAnon.headers.get('vary') || '', /Authorization/i);

    // Authenticated /categories -> private no-store (never cached)
    const catAuth = await fetch(`${base}/categories`, {
      headers: { ...originHeader, Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(catAuth.status, 200);
    assert.equal(catAuth.headers.get('cache-control'), 'private, no-store');
    assert.equal(catAuth.headers.get('cdn-cache-control'), null);

    // 2. Anonymous /display-panel/slides -> CDN cached; authenticated -> private no-store
    const slidesAnon = await fetch(`${base}/display-panel/slides`, { headers: originHeader });
    assert.equal(slidesAnon.status, 200);
    assert.equal(slidesAnon.headers.get('cdn-cache-control'), 'public, s-maxage=30, stale-while-revalidate=120');

    const slidesAuth = await fetch(`${base}/display-panel/slides`, {
      headers: { ...originHeader, Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(slidesAuth.status, 200);
    assert.equal(slidesAuth.headers.get('cache-control'), 'private, no-store');
    assert.equal(slidesAuth.headers.get('cdn-cache-control'), null);

    // 3. Anonymous /products (no ?ids=) -> CDN cached + lean card payload
    const prodsAnon = await fetch(`${base}/products?limit=12`, { headers: originHeader });
    assert.equal(prodsAnon.status, 200);
    assert.equal(prodsAnon.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(prodsAnon.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    assert.equal(prodsAnon.headers.get('cdn-cache-control'), 'public, s-maxage=30, stale-while-revalidate=120');
    const prodsBody = await prodsAnon.json();
    assert.equal('description' in prodsBody.data[0], false);
    assert.equal(prodsBody.data[0].images.length, 2);
    assert.equal('publicId' in prodsBody.data[0].images[0], false);
    assert.equal(prodsBody.data[0].slug, 'minimalist-oak-frame');

    // 4. Anonymous /products?ids=prod-1 -> EXCLUDED from CDN cache
    const idsRes = await fetch(`${base}/products?ids=prod-1`, { headers: originHeader });
    assert.equal(idsRes.status, 200);
    assert.equal(idsRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(idsRes.headers.get('cdn-cache-control'), null);

    // 5. Authenticated admin /products?includeInactive=true -> uncached + full payload
    const adminProdsRes = await fetch(`${base}/products?includeInactive=true`, {
      headers: { ...originHeader, Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminProdsRes.status, 200);
    assert.equal(adminProdsRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(adminProdsRes.headers.get('cdn-cache-control'), null);
    const adminProdsBody = await adminProdsRes.json();
    assert.equal(adminProdsBody.data[0].description, fullProduct.description);
    assert.equal(adminProdsBody.data[0].images.length, 3);

    // 6. Product detail /products/:slug preserves full description & images
    const detailRes = await fetch(`${base}/products/minimalist-oak-frame`);
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.data.description, fullProduct.description);
    assert.equal(detailBody.data.images.length, 3);
    assert.equal(detailBody.data.images[0].publicId, 'joydeal/a');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    prisma.category.findMany = originals.catFindMany;
    prisma.product.findMany = originals.prodFindMany;
    prisma.product.count = originals.prodCount;
    prisma.product.findFirst = originals.prodFindFirst;
    prisma.displaySlide.findMany = originals.slideFindMany;
    prisma.user.findUnique = originals.userFindUnique;
  }
});

test('frontend productService and displayPanelService enforce short-TTL cache, invalidation, and clean signal abort', async () => {
  const { createProductService: createFrontendProductService } = await import(
    '../../frontend/src/services/productService.js'
  );
  const { createDisplayPanelService } = await import(
    '../../frontend/src/services/displayPanelService.js'
  );

  let fakeNow = 1000;
  let productCalls = 0;
  let resolveSlow = null;

  const feProducts = createFrontendProductService({
    listCacheTtlMs: 30000,
    now: () => fakeNow,
    onCatalogMutated: () => feProducts.invalidatePublicCache(),
    client: {
      async get(url, config) {
        productCalls += 1;
        if (config?.params?.search === 'slow') {
          return new Promise((resolve) => {
            resolveSlow = resolve;
          });
        }
        return {
          data: {
            data: [{ id: 'p-1', name: 'Frame' }],
            pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
          },
        };
      },
    },
  });

  // 1. Public list caches within TTL
  await feProducts.getAll({ limit: 12, sort: 'newest' });
  await feProducts.getAll({ sort: 'newest', limit: 12 });
  assert.equal(productCalls, 1);

  // 2. Expiry triggers refresh
  fakeNow += 31000;
  await feProducts.getAll({ limit: 12, sort: 'newest' });
  assert.equal(productCalls, 2);

  // 3. ?ids= hydration never uses cache
  await feProducts.getByIds(['p-1']);
  await feProducts.getByIds(['p-1']);
  assert.equal(productCalls, 4);

  // 4. Signal abort rejects only aborted caller without breaking shared/subsequent calls
  const controller = new AbortController();
  const abortedReq = feProducts.getAll({ search: 'slow' }, { signal: controller.signal });
  controller.abort();
  await assert.rejects(abortedReq, (err) => err.name === 'AbortError');
  resolveSlow?.({ data: { data: [], pagination: { total: 0 } } });

  // Display panel TTL caching & invalidation
  let slideCalls = 0;
  const feSlides = createDisplayPanelService({
    cacheTtlMs: 30000,
    now: () => fakeNow,
    client: {
      async get() {
        slideCalls += 1;
        return { data: { data: [{ id: `slide-${slideCalls}` }] } };
      },
    },
  });

  const s1 = await feSlides.getActiveSlides();
  const s2 = await feSlides.getActiveSlides();
  assert.equal(slideCalls, 1);
  assert.equal(s1[0].id, s2[0].id);

  feSlides.invalidateCache();
  const s3 = await feSlides.getActiveSlides();
  assert.equal(slideCalls, 2);
  assert.equal(s3[0].id, 'slide-2');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const prisma = require('../src/config/prisma');
const {
  MAX_PRODUCT_IDS_QUERY,
  parseProductIdsParam,
  validateProductListQuery,
  validateCreateProduct,
  validateUpdateProduct,
} = require('../src/validators/productValidator');
const {
  CATEGORY_SLUG_MAX_LENGTH,
  validateCreateCategory,
  validateUpdateCategory,
} = require('../src/validators/categoryValidator');
const { createProductService } = require('../src/services/productService');
const { createOrderFromCart } = require('../src/services/orderService');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('categoryService coalesces concurrent requests, protects against invalidation/forceRefresh races, and recovers from errors', async () => {
  const { createCategoryService } = await import('../../frontend/src/services/categoryService.js');

  const pendingCalls = [];
  const requestedUrls = [];
  const mockClient = {
    get(url) {
      requestedUrls.push(url);
      const d = deferred();
      pendingCalls.push(d);
      return d.promise;
    },
    post: async (url, payload) => ({ data: { data: { id: 'cat-new', ...payload } } }),
    put: async (url, payload) => ({ data: { data: { id: 'cat-1', ...payload } } }),
    delete: async () => ({ data: { data: { deleted: true } } }),
  };

  const service = createCategoryService({ client: mockClient });

  // 1. Concurrent requests share one network call
  const r1 = service.getAll();
  const r2 = service.getAll();
  assert.equal(requestedUrls.length, 1);
  pendingCalls[0].resolve({ data: { data: [{ id: 'c1', name: 'Frames' }] } });
  const [res1, res2] = await Promise.all([r1, r2]);
  assert.deepEqual(res1, [{ id: 'c1', name: 'Frames' }]);
  assert.deepEqual(res2, [{ id: 'c1', name: 'Frames' }]);

  // Subsequent normal call uses cache
  const cachedRes = await service.getAll();
  assert.equal(requestedUrls.length, 1);
  assert.deepEqual(cachedRes, [{ id: 'c1', name: 'Frames' }]);

  // 2. Admin includeInactive stays isolated and never hits or mutates public cache
  const adminPromise = service.getAll({ includeInactive: true });
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[1], '/admin/categories');
  pendingCalls[1].resolve({ data: { data: [{ id: 'c2', name: 'Hidden', isActive: false }] } });
  const adminList = await adminPromise;
  assert.equal(adminList[0].id, 'c2');
  assert.deepEqual(await service.getAll(), [{ id: 'c1', name: 'Frames' }]);

  // 3. Invalidation during an in-flight request prevents stale repopulation
  service.invalidatePublicCache();
  const inflightBeforeInvalidate = service.getAll();
  assert.equal(requestedUrls.length, 3);
  service.invalidatePublicCache(); // invalidates mid-flight!
  pendingCalls[2].resolve({ data: { data: [{ id: 'stale', name: 'Stale' }] } });
  await inflightBeforeInvalidate;
  // Because it was invalidated mid-flight, cache remains empty and next call must fetch fresh
  const afterInvalidation = service.getAll();
  assert.equal(requestedUrls.length, 4);
  pendingCalls[3].resolve({ data: { data: [{ id: 'fresh', name: 'Fresh' }] } });
  assert.deepEqual(await afterInvalidation, [{ id: 'fresh', name: 'Fresh' }]);

  // 4. Force refresh during in-flight request & old slow response cannot overwrite newer cached data
  service.invalidatePublicCache();
  const slowOld = service.getAll(); // pendingCalls[4]
  assert.equal(requestedUrls.length, 5);
  const fastNew = service.getAll({ forceRefresh: true }); // pendingCalls[5]
  assert.equal(requestedUrls.length, 6);
  // Newer fast request resolves FIRST
  pendingCalls[5].resolve({ data: { data: [{ id: 'new', name: 'New Data' }] } });
  assert.deepEqual(await fastNew, [{ id: 'new', name: 'New Data' }]);
  // Older slow request resolves SECOND
  pendingCalls[4].resolve({ data: { data: [{ id: 'old', name: 'Old Data' }] } });
  await slowOld;
  // Cache must still hold New Data!
  assert.deepEqual(await service.getAll(), [{ id: 'new', name: 'New Data' }]);
  assert.equal(requestedUrls.length, 6);

  // 5. Failed request clears inflight reference cleanly so retry works
  service.invalidatePublicCache();
  const failing = service.getAll(); // pendingCalls[6]
  assert.equal(requestedUrls.length, 7);
  pendingCalls[6].reject(new Error('Network timeout'));
  await assert.rejects(() => failing, /Network timeout/);
  const recovery = service.getAll(); // pendingCalls[7]
  assert.equal(requestedUrls.length, 8);
  pendingCalls[7].resolve({ data: { data: [{ id: 'ok', name: 'Recovered' }] } });
  assert.deepEqual(await recovery, [{ id: 'ok', name: 'Recovered' }]);
});

test('wishlist hydration API supports targeted bounded product IDs beyond top-50 while hiding inactive products', async () => {
  const catalog = Array.from({ length: 60 }, (_, idx) => {
    const num = idx + 1;
    const isInactiveProduct = num === 59;
    const isInactiveCategory = num === 60;
    return {
      id: `prod-${num}`,
      slug: `frame-${num}`,
      name: `Frame #${num}`,
      sku: `JD-${num}`,
      description: `Long product Markdown description #${num}`,
      price: 500 + num,
      discountPrice: null,
      stock: num === 58 ? 0 : 12,
      isActive: !isInactiveProduct,
      categoryId: isInactiveCategory ? 'cat-inactive' : 'cat-active',
      category: {
        id: isInactiveCategory ? 'cat-inactive' : 'cat-active',
        name: isInactiveCategory ? 'Hidden' : 'Frames',
        slug: isInactiveCategory ? 'hidden' : 'frames',
        isActive: !isInactiveCategory,
      },
      images: [{ id: `img-${num}`, imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/f.jpg', isPrimary: true, sortOrder: 0 }],
      variants: [],
      createdAt: new Date(Date.UTC(2026, 11, 1, 0, num)),
    };
  });

  const mockDb = {
    product: {
      async findMany({ where = {}, select, take }) {
        let rows = catalog.filter((item) => {
          if (where.id?.in && !where.id.in.includes(item.id)) return false;
          if (where.isActive !== undefined && item.isActive !== where.isActive) return false;
          if (where.category?.isActive !== undefined && item.category.isActive !== where.category.isActive) {
            return false;
          }
          return true;
        });
        rows = rows.slice(0, take || rows.length);
        if (!select) return rows;
        return rows.map((row) =>
          Object.fromEntries(
            Object.entries(select)
              .filter(([, on]) => Boolean(on))
              .map(([k]) => [k, row[k]])
          )
        );
      },
      async count() {
        return catalog.filter((item) => item.isActive && item.category.isActive).length;
      },
    },
  };

  // Validate productValidator ids query parameter limits and formats
  assert.equal(parseProductIdsParam(undefined).provided, false);
  assert.deepEqual(parseProductIdsParam('prod-1, prod-58, prod-1').ids, ['prod-1', 'prod-58']);
  assert.ok(parseProductIdsParam('').error);
  assert.ok(parseProductIdsParam('bad id!').error);
  assert.ok(
    parseProductIdsParam(Array.from({ length: MAX_PRODUCT_IDS_QUERY + 1 }, (_, i) => `id-${i}`).join(',')).error
  );
  assert.ok(validateProductListQuery({}, { query: { ids: 'bad/id' } }).some((e) => e.field === 'ids'));

  // Targeted lookup hydrates older product #58 (beyond newest 50) & omits description,
  // while excluding inactive product #59 and inactive-category product #60
  const service = createProductService({ db: mockDb });
  const result = await service.listProducts({ ids: 'prod-58,prod-59,prod-60,prod-deleted' });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, 'prod-58');
  assert.equal(result.items[0].stock, 0);
  assert.equal('description' in result.items[0], false);

  // HTTP route rejects invalid ids query cleanly with 400 and serves valid ids via app
  const origFindMany = prisma.product.findMany;
  prisma.product.findMany = async (args) => mockDb.product.findMany(args);
  const server = http.createServer(app);
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const invalidRes = await fetch(`http://127.0.0.1:${port}/api/products?ids=not@valid`);
    assert.equal(invalidRes.status, 400);

    const validRes = await fetch(`http://127.0.0.1:${port}/api/products?ids=prod-58,prod-59,prod-60`);
    assert.equal(validRes.status, 200);
    const body = await validRes.json();
    assert.equal(body.success, true);
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].id, 'prod-58');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    prisma.product.findMany = origFindMany;
  }
});

test('frontend productService.getByIds and wishlistHydration handle empty, beyond-50, inactive, error/retry, and price updates', async () => {
  const { createProductService: createFrontendProductService } = await import(
    '../../frontend/src/services/productService.js'
  );
  const { resolveWishlistItems, hydrateWishlistEntries } = await import(
    '../../frontend/src/utils/wishlistHydration.js'
  );

  let getCalls = [];
  const feService = createFrontendProductService({
    onCatalogMutated: () => {},
    client: {
      async get(url, config) {
        getCalls.push({ url, params: config?.params });
        return { data: { data: [{ id: 'prod-58', name: 'Older Frame', price: 699, stock: 3 }] } };
      },
    },
  });

  // 1. Empty wishlist triggers 0 API calls
  const emptyResolved = resolveWishlistItems([], { hydratedProducts: null });
  const emptyFetch = await hydrateWishlistEntries([], feService.getByIds);
  assert.equal(emptyResolved.length, 0);
  assert.equal(emptyFetch.length, 0);
  assert.equal(getCalls.length, 0);

  // 2. Targeted hydration for older product beyond newest 50 updates price/stock
  const staleSavedSnapshot = [
    { id: 'prod-58', slug: 'frame-58', name: 'Older Frame', price: 499, discountPrice: 399, stock: 10 },
    { id: 'prod-59', slug: 'frame-59', name: 'Disabled Frame', price: 299, discountPrice: null, stock: 5 },
  ];
  const liveFetched = await hydrateWishlistEntries(staleSavedSnapshot, feService.getByIds);
  assert.equal(getCalls.length, 1);
  assert.equal(getCalls[0].params.ids, 'prod-58,prod-59');

  const resolvedHydrated = resolveWishlistItems(staleSavedSnapshot, {
    hydratedProducts: liveFetched,
    loading: false,
    error: '',
  });
  // prod-58 receives live price/stock (updated 499 -> 699, stock 10 -> 3)
  assert.equal(resolvedHydrated[0].hydrationStatus, 'verified');
  assert.equal(resolvedHydrated[0].product.price, 699);
  assert.equal(resolvedHydrated[0].product.stock, 3);
  // prod-59 (deleted or inactive) stays preserved in list, marked unavailable, stock 0 (not purchasable)
  assert.equal(resolvedHydrated[1].hydrationStatus, 'unavailable');
  assert.equal(resolvedHydrated[1].product.id, 'prod-59');
  assert.equal(resolvedHydrated[1].product.stock, 0);

  // 3. Failed hydration marks entries unverified (non-purchasable) and retry recovers cleanly
  const errored = resolveWishlistItems(staleSavedSnapshot, {
    hydratedProducts: null,
    loading: false,
    error: 'Network timeout',
  });
  assert.equal(errored[0].hydrationStatus, 'unverified_error');
  assert.equal(errored[0].product.stock, 0);
  assert.equal(errored[1].hydrationStatus, 'unverified_error');

  const retried = resolveWishlistItems(staleSavedSnapshot, {
    hydratedProducts: [{ id: 'prod-58', name: 'Older Frame', price: 699, stock: 2 }],
    loading: false,
    error: '',
  });
  assert.equal(retried[0].hydrationStatus, 'verified');
  assert.equal(retried[0].product.stock, 2);

  // Batch chunking > 50 unique IDs issues minimal ceil(N/50) requests
  getCalls = [];
  const seventyIds = Array.from({ length: 70 }, (_, i) => `id-${i}`);
  await feService.getByIds(seventyIds);
  assert.equal(getCalls.length, 2);
});

test('productValidator strictly rejects malformed variant numeric inputs while allowing valid payloads', () => {
  const base = {
    name: 'Walnut Frame',
    description: 'Archival 300 GSM matte print framed cleanly.',
    price: 1199,
    sku: 'JD-WF-01',
    stock: 10,
    categoryId: 'cat-1',
  };

  assert.equal(
    validateCreateProduct({
      ...base,
      variants: [
        { name: 'Size', value: 'A4', additionalPrice: 0, stock: 5 },
        { name: 'Size', value: 'A3', additionalPrice: '350.5', stock: '12' },
        { name: 'Finish', value: 'Matte Black' },
      ],
    }).length,
    0
  );

  const badInputs = ['   ', '', null, true, false, [1], [], {}, { amount: 10 }, -1, '-5', NaN, Infinity, -Infinity, 'abc'];
  for (const badVal of badInputs) {
    const priceErrors = validateCreateProduct({
      ...base,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: badVal, stock: 5 }],
    });
    assert.ok(
      priceErrors.some((e) => e.field === 'variants[0].additionalPrice'),
      `Expected additionalPrice rejection for ${JSON.stringify(badVal)}`
    );

    const stockErrors = validateUpdateProduct({
      variants: [{ name: 'Size', value: 'A4', additionalPrice: 0, stock: badVal }],
    });
    assert.ok(
      stockErrors.some((e) => e.field === 'variants[0].stock'),
      `Expected stock rejection for ${JSON.stringify(badVal)}`
    );
  }

  // Decimal stock rejected
  assert.ok(
    validateCreateProduct({
      ...base,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: 0, stock: 1.5 }],
    }).some((e) => e.field === 'variants[0].stock')
  );
  assert.ok(
    validateCreateProduct({
      ...base,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: 0, stock: '2.5' }],
    }).some((e) => e.field === 'variants[0].stock')
  );
});

test('categoryValidator validates optional slugs (type, length <= 120, non-empty normalized slug)', () => {
  assert.equal(validateCreateCategory({ name: 'Banners' }).length, 0);
  assert.equal(
    validateCreateCategory({ name: 'Banners', slug: 'event-banners-2026' }).length,
    0
  );
  assert.equal(
    validateUpdateCategory({ slug: 'a'.repeat(CATEGORY_SLUG_MAX_LENGTH) }).length,
    0
  );

  for (const badSlug of ['', '   ', '!!!', '---', null, 123, [], {}, 'a'.repeat(CATEGORY_SLUG_MAX_LENGTH + 1)]) {
    const createErrs = validateCreateCategory({ name: 'Banners', slug: badSlug });
    assert.ok(
      createErrs.some((e) => e.field === 'slug'),
      `Expected create slug error for ${JSON.stringify(badSlug)}`
    );

    const updateErrs = validateUpdateCategory({ slug: badSlug });
    assert.ok(
      updateErrs.some((e) => e.field === 'slug'),
      `Expected update slug error for ${JSON.stringify(badSlug)}`
    );
  }
});

test('heroSlideLoader renders only active slide before API settles and limits prefetch to 1 adjacent slide', async () => {
  const { resolveRenderedHeroIndices } = await import('../../frontend/src/utils/heroSlideLoader.js');

  // Initial render before slides API resolves: only Slide 0
  assert.deepEqual(
    [...resolveRenderedHeroIndices({ slideCount: 4, activeSlide: 0, isSlidesLoaded: false, activeSlideReady: false })],
    [0]
  );

  // Slides settled, Slide 0 still downloading: only Slide 0 mounted
  assert.deepEqual(
    [...resolveRenderedHeroIndices({ slideCount: 4, activeSlide: 0, isSlidesLoaded: true, activeSlideReady: false })],
    [0]
  );

  // Slide 0 finished loading: warms ONLY adjacent Slide 1 (Slides 2 & 3 remain deferred)
  assert.deepEqual(
    [...resolveRenderedHeroIndices({ slideCount: 4, activeSlide: 0, isSlidesLoaded: true, activeSlideReady: true })],
    [0, 1]
  );

  // Jumping directly to Slide 2 keeps previous 0, renders 2 immediately, and skips 3 until ready
  assert.deepEqual(
    [
      ...resolveRenderedHeroIndices({
        slideCount: 4,
        activeSlide: 2,
        isSlidesLoaded: true,
        activeSlideReady: false,
        previouslyLoadedIndices: [0, 1],
      }),
    ].sort(),
    [0, 1, 2]
  );
});

test('frontend api.js resolves /api in production when VITE_API_URL is absent and keeps localhost in dev', async () => {
  const { resolveApiBaseUrl } = await import('../../frontend/src/services/api.js');

  assert.equal(resolveApiBaseUrl(undefined, true), '/api');
  assert.equal(resolveApiBaseUrl('', true), '/api');
  assert.equal(resolveApiBaseUrl('   ', true), '/api');
  assert.equal(resolveApiBaseUrl('https://joydeal.store/api', true), 'https://joydeal.store/api');
  assert.equal(resolveApiBaseUrl(undefined, false), 'http://localhost:5000/api');
  assert.equal(resolveApiBaseUrl('http://localhost:5000/api', false), 'http://localhost:5000/api');
});

test('orderService.createOrderFromCart rejects 409 and rolls back transaction if category becomes inactive before atomic stock update', async () => {
  const committedState = {
    addressesCreated: [],
    productStocks: { 'prod-1': 5, 'prod-2': 5 },
    categoryActive: { 'cat-1': true, 'cat-2': true },
    ordersCreated: [],
    paymentsCreated: [],
    cartItems: [
      { id: 'ci-1', productId: 'prod-1', quantity: 1 },
      { id: 'ci-2', productId: 'prod-2', quantity: 1 },
    ],
  };

  let rollbackObserved = false;

  const mockDb = {
    $queryRaw: async () => [{ exists: false }],
    $transaction: async (fn) => {
      // Stage isolated transactional snapshot so throws perform true rollback verification
      const stagedState = {
        addressesCreated: [...committedState.addressesCreated],
        productStocks: { ...committedState.productStocks },
        ordersCreated: [...committedState.ordersCreated],
        paymentsCreated: [...committedState.paymentsCreated],
        cartItems: [...committedState.cartItems],
      };

      const tx = {
        $queryRaw: async () => [{ id: 'cart-1' }],
        order: {
          findUnique: async () => null,
          create: async ({ data }) => {
            stagedState.ordersCreated.push(data);
            stagedState.paymentsCreated.push(data.payments.create);
            return data;
          },
        },
        cart: {
          findUnique: async () => ({
            id: 'cart-1',
            userId: 'user-1',
            items: [
              {
                id: 'ci-1',
                productId: 'prod-1',
                variantId: null,
                customizationId: null,
                quantity: 1,
                product: {
                  id: 'prod-1',
                  name: 'Active Frame 1',
                  sku: 'SKU-1',
                  price: 599,
                  discountPrice: null,
                  stock: stagedState.productStocks['prod-1'],
                  isActive: true,
                  category: { id: 'cat-1', name: 'Frames 1', isActive: true },
                  images: [],
                },
                variant: null,
                customization: null,
              },
              {
                id: 'ci-2',
                productId: 'prod-2',
                variantId: null,
                customizationId: null,
                quantity: 1,
                product: {
                  id: 'prod-2',
                  name: 'Frame Deactivated Mid-Checkout',
                  sku: 'SKU-2',
                  price: 499,
                  discountPrice: null,
                  stock: stagedState.productStocks['prod-2'],
                  isActive: true,
                  category: { id: 'cat-2', name: 'Frames 2', isActive: true },
                  images: [],
                },
                variant: null,
                customization: null,
              },
            ],
          }),
        },
        address: {
          count: async () => 0,
          updateMany: async () => ({ count: 0 }),
          create: async ({ data }) => {
            const created = { id: 'addr-staged', ...data };
            stagedState.addressesCreated.push(created);
            return created;
          },
        },
        product: {
          updateManyAndReturn: async ({ where, data }) => {
            // Simulate concurrent admin category deactivation right before Step 6 atomic update of prod-2
            if (where.id === 'prod-2') {
              committedState.categoryActive['cat-2'] = false;
            }
            const catId = where.id === 'prod-1' ? 'cat-1' : 'cat-2';
            const catMustBeActive = where.category?.isActive === true;
            if (catMustBeActive && !committedState.categoryActive[catId]) {
              return [];
            }
            if (stagedState.productStocks[where.id] < where.stock.gte) {
              return [];
            }
            stagedState.productStocks[where.id] -= data.stock.decrement;
            return [{ id: where.id, name: where.id, sku: where.id, stock: stagedState.productStocks[where.id] }];
          },
        },
        productVariant: {},
        cartItem: {
          deleteMany: async () => {
            stagedState.cartItems = [];
            return { count: 2 };
          },
        },
      };

      try {
        const res = await fn(tx);
        committedState.addressesCreated = stagedState.addressesCreated;
        committedState.productStocks = stagedState.productStocks;
        committedState.ordersCreated = stagedState.ordersCreated;
        committedState.paymentsCreated = stagedState.paymentsCreated;
        committedState.cartItems = stagedState.cartItems;
        return res;
      } catch (err) {
        rollbackObserved = true;
        throw err;
      }
    },
  };

  await assert.rejects(
    () =>
      createOrderFromCart(
        'user-1',
        {
          paymentMethod: 'COD',
          address: {
            fullName: 'Race Tester',
            phone: '9876543210',
            addressLine: '10 Race Road',
            city: 'Pune',
            state: 'Maharashtra',
            postalCode: '411001',
          },
        },
        { db: mockDb }
      ),
    (err) => err.statusCode === 409 && /unavailable or has insufficient stock/i.test(err.message)
  );

  // Confirm full transaction rollback: Step 4 address & Step 6 prod-1 decrement rolled back cleanly
  assert.equal(rollbackObserved, true);
  assert.equal(committedState.addressesCreated.length, 0);
  assert.deepEqual(committedState.productStocks, { 'prod-1': 5, 'prod-2': 5 });
  assert.equal(committedState.ordersCreated.length, 0);
  assert.equal(committedState.paymentsCreated.length, 0);
  assert.equal(committedState.cartItems.length, 2);
});

test('wishlistHydration keeps newly added items in verifying state during incremental load while preserving verified and unavailable entries', async () => {
  const {
    extractWishlistIds,
    pruneHydrationSnapshot,
    resolveWishlistItems,
    hydrateWishlistEntries,
  } = await import('../../frontend/src/utils/wishlistHydration.js');

  const verifiedItem = { id: 'prod-1', slug: 'frame-1', name: 'Verified Frame', price: 499, stock: 5 };
  const liveVerified = { id: 'prod-1', slug: 'frame-1', name: 'Verified Frame', price: 549, stock: 4 };
  const missingItem = { id: 'prod-missing', slug: 'missing', name: 'Removed Frame', price: 799, stock: 2 };
  const addedItem = { id: 'prod-2', slug: 'frame-2', name: 'New Frame', price: 699, stock: 3 };
  const liveAdded = { id: 'prod-2', slug: 'frame-2', name: 'New Frame', price: 649, stock: 6 };

  // Snapshot after initial hydration of [prod-1, prod-missing]
  let snapshot = {
    accountKey: 'guest',
    products: [liveVerified],
    checkedIds: ['prod-1', 'prod-missing'],
  };

  // Incremental addition: prod-2 enters wishlist while prod-1 and prod-missing remain unchanged
  const incrementalItems = [addedItem, verifiedItem, missingItem];
  const checkedSet = new Set(snapshot.checkedIds);
  const hasUnchecked = extractWishlistIds(incrementalItems).some((id) => !checkedSet.has(id));
  assert.equal(hasUnchecked, true);

  // During in-flight re-hydration, prod-2 stays 'verifying' (never flashes 'unavailable'),
  // existing prod-1 keeps verified live price/stock, and already-checked missing stays 'unavailable'
  const duringIncrementalLoad = resolveWishlistItems(incrementalItems, {
    hydratedProducts: snapshot.products,
    checkedIds: snapshot.checkedIds,
    loading: true,
    error: '',
  });
  assert.equal(duringIncrementalLoad[0].hydrationStatus, 'verifying');
  assert.equal(duringIncrementalLoad[0].product.stock, 0);
  assert.equal(duringIncrementalLoad[1].hydrationStatus, 'verified');
  assert.equal(duringIncrementalLoad[1].product.price, 549);
  assert.equal(duringIncrementalLoad[1].product.stock, 4);
  assert.equal(duringIncrementalLoad[2].hydrationStatus, 'unavailable');
  assert.equal(duringIncrementalLoad[2].product.stock, 0);

  // Backwards-compatible call without explicit checkedIds still avoids flashing 'unavailable' while loading=true
  const withoutCheckedIdsWhileLoading = resolveWishlistItems([addedItem, verifiedItem], {
    hydratedProducts: snapshot.products,
    loading: true,
    error: '',
  });
  assert.equal(withoutCheckedIdsWhileLoading[0].hydrationStatus, 'verifying');
  assert.equal(withoutCheckedIdsWhileLoading[1].hydrationStatus, 'verified');

  // After hydration resolves, newly added prod-2 promotes to verified
  const liveFetched = await hydrateWishlistEntries(incrementalItems, async (ids) => {
    assert.deepEqual(ids, ['prod-2', 'prod-1', 'prod-missing']);
    return [liveAdded, liveVerified];
  });
  const resolvedAfterLoad = resolveWishlistItems(incrementalItems, {
    hydratedProducts: liveFetched,
    checkedIds: ['prod-2', 'prod-1', 'prod-missing'],
    loading: false,
    error: '',
  });
  assert.equal(resolvedAfterLoad[0].hydrationStatus, 'verified');
  assert.equal(resolvedAfterLoad[0].product.price, 649);
  assert.equal(resolvedAfterLoad[1].hydrationStatus, 'verified');
  assert.equal(resolvedAfterLoad[2].hydrationStatus, 'unavailable');

  // Pruning removed item ensures removing & re-adding forces fresh verification instead of stale match
  snapshot = pruneHydrationSnapshot(
    { accountKey: 'guest', products: liveFetched, checkedIds: ['prod-2', 'prod-1', 'prod-missing'] },
    [verifiedItem]
  );
  assert.deepEqual(snapshot.checkedIds, ['prod-1']);
  assert.deepEqual(
    snapshot.products.map((p) => p.id),
    ['prod-1']
  );
});

test('productValidator enforces strict numeric validation on top-level price, discountPrice, and stock while preserving valid payloads', () => {
  const validAdminPayload = {
    name: 'Walnut Gallery Frame',
    sku: 'JD-WGF-01',
    price: 999,
    discountPrice: null,
    stock: 10,
    categoryId: 'cat-1',
    description: 'Archival 300 GSM matte print framed cleanly.',
    isActive: true,
    images: [],
  };

  assert.equal(validateCreateProduct(validAdminPayload).length, 0);
  assert.equal(
    validateCreateProduct({
      ...validAdminPayload,
      price: '999.50',
      discountPrice: '499.25',
      stock: '0',
    }).length,
    0
  );
  assert.equal(
    validateCreateProduct({
      name: 'Minimalist Print',
      sku: 'JD-MP-02',
      price: 599,
      categoryId: 'cat-1',
      description: 'Clean unframed postcard print on 300 GSM card.',
    }).length,
    0
  );
  assert.equal(
    validateCreateProduct({
      ...validAdminPayload,
      discountPrice: 0,
      stock: 0,
    }).length,
    0
  );

  // Partial valid updates (including clearing discountPrice with null)
  assert.equal(validateUpdateProduct({ name: 'Renamed Frame' }).length, 0);
  assert.equal(validateUpdateProduct({ price: 1299 }).length, 0);
  assert.equal(validateUpdateProduct({ discountPrice: null }).length, 0);
  assert.equal(validateUpdateProduct({ discountPrice: 499 }).length, 0);
  assert.equal(validateUpdateProduct({ stock: 0 }).length, 0);
  assert.equal(validateUpdateProduct({ price: '1299', discountPrice: '999', stock: '15' }).length, 0);

  const badPriceInputs = [
    undefined,
    null,
    '',
    '   ',
    true,
    false,
    [10],
    [],
    {},
    { amount: 10 },
    0,
    '0',
    -1,
    '-5',
    NaN,
    Infinity,
    -Infinity,
    'abc',
  ];
  for (const badPrice of badPriceInputs) {
    assert.ok(
      validateCreateProduct({ ...validAdminPayload, price: badPrice }).some((e) => e.field === 'price'),
      `Expected create price rejection for ${JSON.stringify(badPrice)}`
    );
    if (badPrice !== undefined) {
      assert.ok(
        validateUpdateProduct({ price: badPrice }).some((e) => e.field === 'price'),
        `Expected update price rejection for ${JSON.stringify(badPrice)}`
      );
    }
  }

  const badDiscountInputs = [
    '',
    '   ',
    true,
    false,
    [10],
    [],
    {},
    { amount: 10 },
    -1,
    '-5',
    NaN,
    Infinity,
    -Infinity,
    'abc',
  ];
  for (const badDiscount of badDiscountInputs) {
    assert.ok(
      validateCreateProduct({ ...validAdminPayload, discountPrice: badDiscount }).some(
        (e) => e.field === 'discountPrice'
      ),
      `Expected create discountPrice rejection for ${JSON.stringify(badDiscount)}`
    );
    assert.ok(
      validateUpdateProduct({ discountPrice: badDiscount }).some(
        (e) => e.field === 'discountPrice'
      ),
      `Expected update discountPrice rejection for ${JSON.stringify(badDiscount)}`
    );
  }

  // Discount price must be strictly less than price when price is present
  assert.ok(
    validateCreateProduct({ ...validAdminPayload, price: 500, discountPrice: 500 }).some(
      (e) => e.field === 'discountPrice'
    )
  );
  assert.ok(
    validateUpdateProduct({ price: 500, discountPrice: 500 }).some(
      (e) => e.field === 'discountPrice'
    )
  );
  assert.ok(
    validateUpdateProduct({ price: '500', discountPrice: '600' }).some(
      (e) => e.field === 'discountPrice'
    )
  );

  const badStockInputs = [
    null,
    '',
    '   ',
    true,
    false,
    [10],
    [],
    {},
    { amount: 10 },
    -1,
    '-5',
    1.5,
    '2.5',
    NaN,
    Infinity,
    -Infinity,
    'abc',
  ];
  for (const badStock of badStockInputs) {
    assert.ok(
      validateCreateProduct({ ...validAdminPayload, stock: badStock }).some((e) => e.field === 'stock'),
      `Expected create stock rejection for ${JSON.stringify(badStock)}`
    );
    assert.ok(
      validateUpdateProduct({ stock: badStock }).some((e) => e.field === 'stock'),
      `Expected update stock rejection for ${JSON.stringify(badStock)}`
    );
  }
});

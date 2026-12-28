const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const {
  validateCreateCategory,
  validateUpdateCategory,
  isSafeCategoryImageUrl,
} = require('../src/validators/categoryValidator');
const {
  MAX_PRODUCT_VARIANTS,
  validateCreateProduct,
  validateUpdateProduct,
} = require('../src/validators/productValidator');
const {
  formatCartResponse,
  addCartItem,
  updateCartItem,
} = require('../src/services/cartService');
const { createOrderFromCart } = require('../src/services/orderService');

async function startTempServer(expressApp) {
  const server = http.createServer(expressApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('CORS rejects disallowed browser origins with HTTP 403 instead of HTTP 500', async () => {
  const { baseUrl, close } = await startTempServer(app);
  try {
    const blocked = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://untrusted.example.com' },
    });
    assert.equal(blocked.status, 403);
    const body = await blocked.json();
    assert.equal(body.success, false);
    assert.match(body.message, /not allowed by CORS/i);

    const allowed = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  } finally {
    await close();
  }
});

test('categoryValidator enforces safe image URLs and length bounds on create and update', () => {
  assert.equal(isSafeCategoryImageUrl('https://res.cloudinary.com/demo/image/upload/v1/cat.jpg'), true);
  assert.equal(isSafeCategoryImageUrl('http://localhost:5173/images/cat.png'), true);
  assert.equal(isSafeCategoryImageUrl('/assets/categories/frames.webp'), true);
  assert.equal(isSafeCategoryImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeCategoryImageUrl('data:image/png;base64,AAA'), false);
  assert.equal(isSafeCategoryImageUrl('//evil.example.com/pic.jpg'), false);
  assert.equal(isSafeCategoryImageUrl('/\\evil'), false);

  assert.equal(
    validateCreateCategory({
      name: 'Postcards',
      description: 'Archival 300 GSM postcards',
      image: '/images/postcards.jpg',
    }).length,
    0
  );
  assert.equal(
    validateCreateCategory({
      name: 'Frames',
      image: '',
    }).length,
    0
  );

  assert.ok(
    validateCreateCategory({ name: 'A'.repeat(101) }).some((e) => e.field === 'name')
  );
  assert.ok(
    validateCreateCategory({ name: 'Valid Name', description: 'D'.repeat(1001) }).some(
      (e) => e.field === 'description'
    )
  );
  assert.ok(
    validateCreateCategory({ name: 'Valid Name', image: 'javascript:alert(1)' }).some(
      (e) => e.field === 'image'
    )
  );
  assert.ok(
    validateUpdateCategory({ image: '//cdn.attacker.com/x.png' }).some((e) => e.field === 'image')
  );
  assert.ok(
    validateUpdateCategory({ name: 'B'.repeat(101) }).some((e) => e.field === 'name')
  );
});

test('productValidator validates variants[] fields and rejects malformed or negative values', () => {
  const validBase = {
    name: 'Oak Motivational Frame',
    description: 'Clean archival 300 GSM framed matte print for interiors.',
    price: 999,
    sku: 'JD-MF-101',
    stock: 15,
    categoryId: 'cat-1',
  };

  assert.equal(validateCreateProduct(validBase).length, 0);
  assert.equal(
    validateCreateProduct({
      ...validBase,
      variants: [
        { name: 'Size', value: 'A4', additionalPrice: 0, stock: 10 },
        { name: 'Size', value: 'A3', additionalPrice: 350, stock: 5 },
      ],
    }).length,
    0
  );

  assert.ok(
    validateCreateProduct({ ...validBase, variants: 'invalid' }).some((e) => e.field === 'variants')
  );
  assert.ok(
    validateCreateProduct({
      ...validBase,
      variants: [{ name: '', value: 'A4', additionalPrice: 0, stock: 5 }],
    }).some((e) => e.field === 'variants[0].name')
  );
  assert.ok(
    validateCreateProduct({
      ...validBase,
      variants: [{ name: 'Size', value: '   ', additionalPrice: 0, stock: 5 }],
    }).some((e) => e.field === 'variants[0].value')
  );
  assert.ok(
    validateCreateProduct({
      ...validBase,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: -50, stock: 5 }],
    }).some((e) => e.field === 'variants[0].additionalPrice')
  );
  assert.ok(
    validateCreateProduct({
      ...validBase,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: true, stock: 5 }],
    }).some((e) => e.field === 'variants[0].additionalPrice')
  );
  assert.ok(
    validateCreateProduct({
      ...validBase,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: 0, stock: -1 }],
    }).some((e) => e.field === 'variants[0].stock')
  );
  assert.ok(
    validateCreateProduct({
      ...validBase,
      variants: [{ name: 'Size', value: 'A4', additionalPrice: 0, stock: 1.5 }],
    }).some((e) => e.field === 'variants[0].stock')
  );
  assert.ok(
    validateUpdateProduct({
      variants: [
        { name: 'Size', value: 'A4' },
        { name: 'size', value: 'a4' },
      ],
    }).some((e) => e.message.includes('Duplicate variant'))
  );
  assert.ok(
    validateUpdateProduct({
      variants: Array.from({ length: MAX_PRODUCT_VARIANTS + 1 }, (_, i) => ({
        name: 'Option',
        value: `V${i}`,
      })),
    }).some((e) => e.field === 'variants')
  );
});

test('cartService rejects inactive-category additions/updates and marks existing cart items unavailable without deleting them', async () => {
  const hiddenCategoryProduct = {
    id: 'prod-hidden-cat',
    name: 'Hidden Category Print',
    slug: 'hidden-cat-print',
    sku: 'JD-HID-01',
    price: 799,
    discountPrice: null,
    stock: 10,
    isActive: true,
    category: { id: 'cat-off', name: 'Hidden', slug: 'hidden', isActive: false },
    variants: [],
    images: [],
  };

  const formattedCart = formatCartResponse({
    id: 'cart-1',
    items: [
      {
        id: 'ci-1',
        productId: 'prod-hidden-cat',
        variantId: null,
        customizationId: null,
        quantity: 2,
        product: hiddenCategoryProduct,
        variant: null,
        customization: null,
      },
    ],
  });

  assert.equal(formattedCart.items.length, 1);
  assert.equal(formattedCart.items[0].isAvailable, false);
  assert.equal(formattedCart.items[0].maxLineQuantity, 0);
  assert.equal(formattedCart.hasStockIssues, true);
  assert.match(formattedCart.items[0].stockIssue, /category is currently unavailable/i);

  const mockDb = {
    product: {
      findUnique: async () => hiddenCategoryProduct,
    },
    cartItem: {
      findFirst: async () => ({
        id: 'ci-1',
        productId: 'prod-hidden-cat',
        variantId: null,
        customizationId: null,
        quantity: 1,
        cart: { items: [{ id: 'ci-1', productId: 'prod-hidden-cat', variantId: null, quantity: 1 }] },
        product: hiddenCategoryProduct,
        variant: null,
        customization: null,
      }),
    },
  };

  await assert.rejects(
    () => addCartItem('user-1', { productId: 'prod-hidden-cat', quantity: 1 }, { db: mockDb }),
    (err) => err.statusCode === 404
  );

  await assert.rejects(
    () => updateCartItem('user-1', 'ci-1', { quantity: 2 }, { db: mockDb }),
    (err) => err.statusCode === 400
  );
});

test('orderService.createOrderFromCart blocks checkout of inactive-category items without modifying stock or cart', async () => {
  let stockUpdateCalled = false;
  let orderCreateCalled = false;
  let cartCleared = false;

  const mockDb = {
    $queryRaw: async () => [{ exists: false }],
    $transaction: async (fn) => {
      const tx = {
        $queryRaw: async () => [{ id: 'cart-1' }],
        order: {
          findUnique: async () => null,
          create: async () => {
            orderCreateCalled = true;
            return {};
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
                  name: 'Disabled Category Frame',
                  sku: 'SKU-DIS-1',
                  price: 899,
                  discountPrice: null,
                  stock: 5,
                  isActive: true,
                  category: { id: 'cat-dis', name: 'Hidden', isActive: false },
                  images: [],
                },
                variant: null,
                customization: null,
              },
            ],
          }),
        },
        address: {
          findFirst: async () => ({
            id: 'addr-1',
            userId: 'user-1',
            fullName: 'Test User',
            phone: '9999999999',
            addressLine: '10 Park Street',
            city: 'Kolkata',
            state: 'West Bengal',
            postalCode: '700016',
            country: 'India',
          }),
        },
        product: {
          updateManyAndReturn: async () => {
            stockUpdateCalled = true;
            return [];
          },
        },
        productVariant: {},
        cartItem: {
          deleteMany: async () => {
            cartCleared = true;
            return { count: 0 };
          },
        },
      };
      return fn(tx);
    },
  };

  await assert.rejects(
    () => createOrderFromCart('user-1', { addressId: 'addr-1', paymentMethod: 'COD' }, { db: mockDb }),
    (err) => err.statusCode === 400 && /inactive category/i.test(err.message)
  );
  assert.equal(stockUpdateCalled, false);
  assert.equal(orderCreateCalled, false);
  assert.equal(cartCleared, false);
});

test('frontend cloudinaryImage helper transforms only valid Cloudinary delivery URLs', async () => {
  const {
    isCloudinaryUploadUrl,
    optimizeCloudinaryUrl,
    buildCloudinarySrcSet,
  } = await import('../../frontend/src/utils/cloudinaryImage.js');

  const sampleCloudinary =
    'https://res.cloudinary.com/joydeal/image/upload/v1735000000/joydeal/products/frame-1.jpg';
  const optimizedCard = optimizeCloudinaryUrl(sampleCloudinary, {
    width: 640,
    height: 800,
    crop: 'fill',
    gravity: 'auto',
  });
  assert.equal(
    optimizedCard,
    'https://res.cloudinary.com/joydeal/image/upload/f_auto,q_auto,c_fill,w_640,h_800,g_auto/v1735000000/joydeal/products/frame-1.jpg'
  );

  const optimizedHero = optimizeCloudinaryUrl(sampleCloudinary, { width: 1600, crop: 'limit' });
  assert.equal(
    optimizedHero,
    'https://res.cloudinary.com/joydeal/image/upload/f_auto,q_auto,c_limit,w_1600/v1735000000/joydeal/products/frame-1.jpg'
  );

  const srcSet = buildCloudinarySrcSet(sampleCloudinary, [360, 640], {
    crop: 'fill',
    gravity: 'auto',
    aspectRatio: 1.25,
  });
  assert.match(srcSet, /w_360,h_450,g_auto\/v1735000000\/joydeal\/products\/frame-1\.jpg 360w/);
  assert.match(srcSet, /w_640,h_800,g_auto\/v1735000000\/joydeal\/products\/frame-1\.jpg 640w/);

  // Unsplash, relative, pre-transformed, and signed Cloudinary URLs remain completely untouched
  const unsplash = 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1800&q=80';
  assert.equal(isCloudinaryUploadUrl(unsplash), false);
  assert.equal(optimizeCloudinaryUrl(unsplash, { width: 640 }), unsplash);
  assert.equal(buildCloudinarySrcSet(unsplash, [360, 640]), undefined);

  assert.equal(optimizeCloudinaryUrl('/assets/local.png', { width: 400 }), '/assets/local.png');

  const signed = 'https://res.cloudinary.com/joydeal/image/upload/s--AbC123--/v1/joydeal/signed.jpg';
  assert.equal(isCloudinaryUploadUrl(signed), false);
  assert.equal(optimizeCloudinaryUrl(signed, { width: 640 }), signed);

  const preTransformed =
    'https://res.cloudinary.com/joydeal/image/upload/c_scale,w_500/v1/joydeal/already.jpg';
  assert.equal(optimizeCloudinaryUrl(preTransformed, { width: 640 }), preTransformed);
});

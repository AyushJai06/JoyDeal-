const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const {
  DELIVERY_CHARGE,
  COD_FREE_SHIPPING_THRESHOLD,
  PREPAID_FREE_SHIPPING_ABOVE,
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_FEE,
  normalizePaymentMethod,
  computeShippingCost,
  computeFreeShippingRemaining,
  getShippingPolicy,
} = require('../src/utils/pricing');
const { formatCartResponse } = require('../src/services/cartService');
const { getPaymentMethods } = require('../src/controllers/paymentController');
const { validateCheckout } = require('../src/validators/orderValidator');
const { createOrderFromCart } = require('../src/services/orderService');
const prisma = require('../src/config/prisma');
const { signToken } = require('../src/utils/jwt');
const app = require('../src/app');

function makeCartWithPrice(unitPrice, quantity = 1) {
  return {
    id: 'cart-test-1',
    items: [
      {
        id: 'ci-1',
        productId: 'prod-1',
        variantId: null,
        customizationId: null,
        quantity,
        product: {
          id: 'prod-1',
          name: 'Test Frame',
          slug: 'test-frame',
          sku: 'TEST-FRAME-1',
          price: unitPrice,
          discountPrice: null,
          stock: 10,
          isActive: true,
          category: { id: 'cat-1', name: 'Frames', slug: 'frames' },
          images: [{ id: 'img-1', imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', altText: 'Test', isPrimary: true }],
        },
        variant: null,
        customization: null,
      },
    ],
  };
}

test('pricing.js enforces exact Prepaid and COD delivery charge thresholds', () => {
  assert.equal(DELIVERY_CHARGE, 49);
  assert.equal(FLAT_SHIPPING_FEE, 49);
  assert.equal(PREPAID_FREE_SHIPPING_ABOVE, 499);
  assert.equal(COD_FREE_SHIPPING_THRESHOLD, 699);
  assert.equal(FREE_SHIPPING_THRESHOLD, 699);

  assert.equal(normalizePaymentMethod('COD'), 'COD');
  assert.equal(normalizePaymentMethod('ONLINE'), 'ONLINE');
  assert.equal(normalizePaymentMethod('prepaid'), 'ONLINE');

  // Empty or non-positive subtotals always return 0
  for (const emptyAmount of [-50, 0]) {
    assert.equal(computeShippingCost(emptyAmount, 'COD'), 0);
    assert.equal(computeShippingCost(emptyAmount, 'ONLINE'), 0);
    assert.equal(computeShippingCost(emptyAmount, 'PREPAID'), 0);
    assert.equal(computeFreeShippingRemaining(emptyAmount, 'COD'), 0);
    assert.equal(computeFreeShippingRemaining(emptyAmount, 'ONLINE'), 0);
  }

  // Prepaid: ₹499 or below => ₹49; above ₹499 => FREE
  for (const amount of [1, 299, 498.99, 499]) {
    assert.equal(computeShippingCost(amount, 'ONLINE'), 49, `Expected ₹49 for Prepaid ₹${amount}`);
    assert.equal(computeShippingCost(amount, 'PREPAID'), 49, `Expected ₹49 for PREPAID ₹${amount}`);
  }
  for (const amount of [499.01, 500, 698, 699, 1299]) {
    assert.equal(computeShippingCost(amount, 'ONLINE'), 0, `Expected FREE for Prepaid ₹${amount}`);
    assert.equal(computeShippingCost(amount, 'PREPAID'), 0, `Expected FREE for PREPAID ₹${amount}`);
  }

  // COD: below ₹699 => ₹49; ₹699 or above => FREE
  for (const amount of [1, 299, 499, 500, 698, 698.99]) {
    assert.equal(computeShippingCost(amount, 'COD'), 49, `Expected ₹49 for COD ₹${amount}`);
    assert.equal(computeShippingCost(amount), 49, `Expected ₹49 for default COD ₹${amount}`);
  }
  for (const amount of [699, 700, 1299]) {
    assert.equal(computeShippingCost(amount, 'COD'), 0, `Expected FREE for COD ₹${amount}`);
    assert.equal(computeShippingCost(amount), 0, `Expected FREE for default COD ₹${amount}`);
  }

  // Remaining amount to unlock free shipping
  assert.equal(computeFreeShippingRemaining(299, 'COD'), 400);
  assert.equal(computeFreeShippingRemaining(499, 'COD'), 200);
  assert.equal(computeFreeShippingRemaining(698, 'COD'), 1);
  assert.equal(computeFreeShippingRemaining(699, 'COD'), 0);
  assert.equal(computeFreeShippingRemaining(1000, 'COD'), 0);

  assert.equal(computeFreeShippingRemaining(299, 'ONLINE'), 201);
  assert.equal(computeFreeShippingRemaining(499, 'ONLINE'), 1);
  assert.equal(computeFreeShippingRemaining(499.01, 'ONLINE'), 0);
  assert.equal(computeFreeShippingRemaining(500, 'ONLINE'), 0);

  const policy = getShippingPolicy();
  assert.equal(policy.deliveryCharge, 49);
  assert.equal(policy.cod.freeThreshold, 699);
  assert.equal(policy.prepaid.freeAbove, 499);
});

test('cartService.formatCartResponse computes COD and Prepaid delivery summaries accurately', () => {
  const c499 = formatCartResponse(makeCartWithPrice(499));
  assert.equal(c499.subtotal, 499);
  assert.equal(c499.shippingCost, 49);
  assert.equal(c499.freeShippingRemaining, 200);
  assert.equal(c499.estimatedTotal, 548);
  assert.deepEqual(c499.shippingByMethod.COD, {
    shippingCost: 49,
    freeShippingRemaining: 200,
    estimatedTotal: 548,
  });
  assert.deepEqual(c499.shippingByMethod.ONLINE, {
    shippingCost: 49,
    freeShippingRemaining: 1,
    estimatedTotal: 548,
  });

  const c500Cod = formatCartResponse(makeCartWithPrice(500));
  assert.equal(c500Cod.shippingCost, 49);
  assert.equal(c500Cod.freeShippingRemaining, 199);
  assert.equal(c500Cod.estimatedTotal, 549);
  assert.deepEqual(c500Cod.shippingByMethod.ONLINE, {
    shippingCost: 0,
    freeShippingRemaining: 0,
    estimatedTotal: 500,
  });

  const c500Prepaid = formatCartResponse(makeCartWithPrice(500), { paymentMethod: 'ONLINE' });
  assert.equal(c500Prepaid.shippingCost, 0);
  assert.equal(c500Prepaid.freeShippingRemaining, 0);
  assert.equal(c500Prepaid.estimatedTotal, 500);

  const c698 = formatCartResponse(makeCartWithPrice(698));
  assert.equal(c698.shippingCost, 49);
  assert.equal(c698.freeShippingRemaining, 1);
  assert.equal(c698.estimatedTotal, 747);
  assert.equal(c698.shippingByMethod.ONLINE.shippingCost, 0);

  const c699 = formatCartResponse(makeCartWithPrice(699));
  assert.equal(c699.shippingCost, 0);
  assert.equal(c699.freeShippingRemaining, 0);
  assert.equal(c699.estimatedTotal, 699);
  assert.equal(c699.shippingByMethod.ONLINE.shippingCost, 0);
});

test('paymentController and orderValidator keep online payments disabled and expose new shippingPolicy', async () => {
  let payload;
  let statusCode;
  await getPaymentMethods(
    {},
    {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        payload = body;
      },
    },
    (err) => {
      if (err) throw err;
    }
  );

  assert.equal(statusCode, 200);
  assert.equal(payload.success, true);
  const cod = payload.data.methods.find((m) => m.code === 'COD');
  const online = payload.data.methods.find((m) => m.code === 'ONLINE');
  assert.equal(cod.enabled, true);
  assert.equal(online.enabled, false);
  assert.equal(online.status, 'COMING_SOON');
  assert.equal(payload.data.shippingPolicy.deliveryCharge, 49);
  assert.equal(payload.data.shippingPolicy.flatFeeBelowThreshold, 49);
  assert.equal(payload.data.shippingPolicy.freeThreshold, 699);
  assert.equal(payload.data.shippingPolicy.cod.freeThreshold, 699);
  assert.equal(payload.data.shippingPolicy.prepaid.freeAbove, 499);

  const onlineValidationErrors = validateCheckout({
    addressId: 'addr-1',
    paymentMethod: 'ONLINE',
  });
  assert.equal(
    onlineValidationErrors.some((e) => e.field === 'paymentMethod'),
    true
  );

  // Confirm /api/payments/online still returns 501 (not implemented) with auth
  const origIsUserCols = prisma.$queryRaw;
  const origFindUser = prisma.user.findUnique;
  prisma.$queryRaw = async (strings) => {
    const q = Array.isArray(strings) ? strings.join(' ') : String(strings);
    if (q.includes('information_schema.columns')) {
      return [{ column_name: 'isActive' }, { column_name: 'lastLoginAt' }];
    }
    return [];
  };
  prisma.user.findUnique = async () => ({
    id: 'cust-1',
    name: 'Test Customer',
    email: 'cust@example.com',
    phone: '9876543210',
    role: 'CUSTOMER',
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date(),
  });

  const server = http.createServer(app);
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const token = signToken({ id: 'cust-1', role: 'CUSTOMER' });
    const res = await fetch(`http://127.0.0.1:${port}/api/payments/online`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(res.status, 501);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    prisma.$queryRaw = origIsUserCols;
    prisma.user.findUnique = origFindUser;
  }
});

test('orderService.createOrderFromCart calculates COD delivery charge accurately and blocks ONLINE', async () => {
  await assert.rejects(
    () => createOrderFromCart('user-1', { addressId: 'addr-1', paymentMethod: 'ONLINE' }),
    (err) => err.statusCode === 400
  );

  const origQueryRaw = prisma.$queryRaw;
  const origTx = prisma.$transaction;

  async function runCheckoutForSubtotal(unitPrice) {
    let createdOrderPayload = null;
    prisma.$queryRaw = async (strings) => {
      const q = Array.isArray(strings) ? strings.join(' ') : String(strings);
      if (q.includes('to_regclass')) {
        return [{ exists: false }];
      }
      return [];
    };
    prisma.$transaction = async (fn) => {
      const tx = {
        $queryRaw: async (strings) => {
          const q = Array.isArray(strings) ? strings.join(' ') : String(strings);
          if (q.includes('to_regclass')) return [{ exists: false }];
          return [{ id: 'cart-1' }];
        },
        order: {
          findUnique: async () => null,
          create: async ({ data }) => {
            createdOrderPayload = data;
            return {
              id: 'order-1',
              orderNumber: data.orderNumber,
              subtotal: data.subtotal,
              shippingCost: data.shippingCost,
              discount: data.discount,
              totalAmount: data.totalAmount,
              orderStatus: data.orderStatus,
              paymentStatus: data.paymentStatus,
              paymentMethod: data.paymentMethod,
              shippingAddress: data.shippingAddress,
              items: data.items.create,
              payments: [data.payments.create],
            };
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
                  name: 'Test Frame',
                  sku: 'SKU-1',
                  price: unitPrice,
                  discountPrice: null,
                  stock: 5,
                  isActive: true,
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
            fullName: 'Asha Rao',
            phone: '9876543210',
            addressLine: '12 MG Road',
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560001',
            country: 'India',
          }),
        },
        product: {
          updateManyAndReturn: async () => [{ id: 'prod-1', name: 'Test Frame', sku: 'SKU-1', stock: 4 }],
        },
        productVariant: {},
        cartItem: {
          deleteMany: async () => ({ count: 1 }),
        },
      };
      return fn(tx);
    };

    return {
      result: await createOrderFromCart('user-1', {
        addressId: 'addr-1',
        paymentMethod: 'COD',
      }),
      createdOrderPayload,
    };
  }

  try {
    const order499 = await runCheckoutForSubtotal(499);
    assert.equal(order499.createdOrderPayload.shippingCost, 49);
    assert.equal(order499.createdOrderPayload.totalAmount, 548);
    assert.equal(order499.createdOrderPayload.payments.create.amount, 548);

    const order698 = await runCheckoutForSubtotal(698);
    assert.equal(order698.createdOrderPayload.shippingCost, 49);
    assert.equal(order698.createdOrderPayload.totalAmount, 747);
    assert.equal(order698.createdOrderPayload.payments.create.amount, 747);

    const order699 = await runCheckoutForSubtotal(699);
    assert.equal(order699.createdOrderPayload.shippingCost, 0);
    assert.equal(order699.createdOrderPayload.totalAmount, 699);
    assert.equal(order699.createdOrderPayload.payments.create.amount, 699);
  } finally {
    prisma.$queryRaw = origQueryRaw;
    prisma.$transaction = origTx;
  }
});

test('frontend shipping helper and Navbar announcement bar match exact policy', async () => {
  const shippingMod = await import('../../frontend/src/utils/shipping.js');

  assert.equal(shippingMod.computeDeliveryCharge(0, 'COD'), 0);
  assert.equal(shippingMod.computeDeliveryCharge(0, 'ONLINE'), 0);

  // Prepaid thresholds
  assert.equal(shippingMod.computeDeliveryCharge(299, 'ONLINE'), 49);
  assert.equal(shippingMod.computeDeliveryCharge(499, 'ONLINE'), 49);
  assert.equal(shippingMod.computeDeliveryCharge(499.01, 'ONLINE'), 0);
  assert.equal(shippingMod.computeDeliveryCharge(500, 'ONLINE'), 0);
  assert.equal(shippingMod.computeDeliveryCharge(699, 'PREPAID'), 0);

  // COD thresholds
  assert.equal(shippingMod.computeDeliveryCharge(299, 'COD'), 49);
  assert.equal(shippingMod.computeDeliveryCharge(499, 'COD'), 49);
  assert.equal(shippingMod.computeDeliveryCharge(500, 'COD'), 49);
  assert.equal(shippingMod.computeDeliveryCharge(698.99, 'COD'), 49);
  assert.equal(shippingMod.computeDeliveryCharge(699, 'COD'), 0);
  assert.equal(shippingMod.computeDeliveryCharge(999, 'COD'), 0);

  // Free delivery remaining parity
  assert.equal(shippingMod.computeFreeDeliveryRemaining(499, 'COD'), 200);
  assert.equal(shippingMod.computeFreeDeliveryRemaining(698, 'COD'), 1);
  assert.equal(shippingMod.computeFreeDeliveryRemaining(699, 'COD'), 0);
  assert.equal(shippingMod.computeFreeDeliveryRemaining(499, 'ONLINE'), 1);
  assert.equal(shippingMod.computeFreeDeliveryRemaining(500, 'ONLINE'), 0);

  const navbarSource = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/Navbar.jsx'),
    'utf8'
  );
  assert.equal(
    navbarSource.includes(
      'CRAFTED TO ORDER IN INDIA · ARCHIVAL 300 GSM PRINTS · FREE SHIPPING ON PREPAID ORDERS ABOVE ₹499'
    ),
    true
  );
});

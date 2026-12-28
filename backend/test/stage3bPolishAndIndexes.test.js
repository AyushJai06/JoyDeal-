const test = require('node:test');
const assert = require('node:assert/strict');

const { listAdminOrders, getAdminOrder } = require('../src/services/orderService');

test('descriptionParser handles empty, plain text, headings, bold, lists, and CRLF breaks cleanly', async () => {
  const { parseInlineSegments, parseProductDescription } = await import(
    '../../frontend/src/utils/descriptionParser.js'
  );

  // Empty / non-string inputs
  assert.deepEqual(parseInlineSegments(''), []);
  assert.deepEqual(parseInlineSegments(null), []);
  assert.deepEqual(parseProductDescription(''), []);
  assert.deepEqual(parseProductDescription('   \n  \r\n '), []);
  assert.deepEqual(parseProductDescription(null), []);
  assert.deepEqual(parseProductDescription(undefined), []);

  // Plain text fallback and soft line breaks within one paragraph
  assert.deepEqual(parseProductDescription('Line one\r\nLine two'), [
    {
      type: 'paragraph',
      lines: [
        [{ type: 'text', value: 'Line one' }],
        [{ type: 'text', value: 'Line two' }],
      ],
    },
  ]);

  // Mixed catalog Markdown: ## / ### headings, bold inline, - and * bullets, separate paragraphs
  const sample = [
    '## Product Overview',
    'Printed on **300 GSM** archival paper with **matte finish**.',
    '',
    '### Key Highlights',
    '- Solid **teakwood** frame',
    '  * Shatter-resistant **acrylic** front',
    '',
    'Carefully packed for doorstep delivery.',
  ].join('\n');

  assert.deepEqual(parseProductDescription(sample), [
    {
      type: 'heading',
      level: 2,
      segments: [{ type: 'text', value: 'Product Overview' }],
    },
    {
      type: 'paragraph',
      lines: [
        [
          { type: 'text', value: 'Printed on ' },
          { type: 'bold', value: '300 GSM' },
          { type: 'text', value: ' archival paper with ' },
          { type: 'bold', value: 'matte finish' },
          { type: 'text', value: '.' },
        ],
      ],
    },
    {
      type: 'heading',
      level: 3,
      segments: [{ type: 'text', value: 'Key Highlights' }],
    },
    {
      type: 'list',
      items: [
        [
          { type: 'text', value: 'Solid ' },
          { type: 'bold', value: 'teakwood' },
          { type: 'text', value: ' frame' },
        ],
        [
          { type: 'text', value: 'Shatter-resistant ' },
          { type: 'bold', value: 'acrylic' },
          { type: 'text', value: ' front' },
        ],
      ],
    },
    {
      type: 'paragraph',
      lines: [[{ type: 'text', value: 'Carefully packed for doorstep delivery.' }]],
    },
  ]);
});

test('descriptionParser handles unclosed bold, empty ****, and keeps raw HTML/script text inert', async () => {
  const { parseInlineSegments, parseProductDescription } = await import(
    '../../frontend/src/utils/descriptionParser.js'
  );

  // Unclosed ** and empty **** must remain literal text
  assert.deepEqual(parseInlineSegments('Price **unclosed'), [
    { type: 'text', value: 'Price **unclosed' },
  ]);
  assert.deepEqual(parseInlineSegments('Before **** after **bold**'), [
    { type: 'text', value: 'Before ****' },
    { type: 'text', value: ' after ' },
    { type: 'bold', value: 'bold' },
  ]);

  // HTML/XSS strings must stay untouched as literal string values for React text nodes
  const xssInput =
    '### <script>alert(1)</script> Overview\n- **<img src=x onerror=alert(1)>** safe text';
  assert.deepEqual(parseProductDescription(xssInput), [
    {
      type: 'heading',
      level: 3,
      segments: [{ type: 'text', value: '<script>alert(1)</script> Overview' }],
    },
    {
      type: 'list',
      items: [
        [
          { type: 'bold', value: '<img src=x onerror=alert(1)>' },
          { type: 'text', value: ' safe text' },
        ],
      ],
    },
  ]);
});

test('listAdminOrders uses lean ADMIN_ORDER_LIST_SELECT while getAdminOrder returns full order details', async () => {
  const captured = {
    findManyArgs: null,
    countArgs: null,
    findFirstArgs: null,
  };

  const sampleListRow = {
    id: 'ord_1',
    orderNumber: 'JD-20261228-100001',
    totalAmount: '1299.00',
    orderStatus: 'SHIPPED',
    paymentStatus: 'PENDING',
    paymentMethod: 'COD',
    shippingAddress: {
      fullName: 'Aarav Sharma',
      city: 'Jaipur',
      state: 'Rajasthan',
    },
    createdAt: new Date('2026-12-28T10:00:00.000Z'),
    user: {
      id: 'usr_1',
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
    },
    items: [{ quantity: 2 }, { quantity: 1 }],
  };

  const sampleFullRow = {
    ...sampleListRow,
    userId: 'usr_1',
    addressId: 'addr_1',
    subtotal: '1250.00',
    shippingCost: '49.00',
    discount: '0.00',
    notes: 'Call before delivery',
    user: {
      id: 'usr_1',
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      phone: '9876543210',
    },
    items: [
      {
        id: 'oi_1',
        productId: 'prod_1',
        productName: 'Custom Photo Frame',
        sku: 'CPF-01',
        quantity: 2,
        unitPrice: '500.00',
        lineTotal: '1000.00',
        customizationSnapshot: {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
          note: 'Birthday frame',
        },
      },
      {
        id: 'oi_2',
        productId: 'prod_2',
        productName: 'Minimal Postcard',
        sku: 'PC-01',
        quantity: 1,
        unitPrice: '250.00',
        lineTotal: '250.00',
        customizationSnapshot: null,
      },
    ],
    payments: [
      {
        id: 'pay_1',
        orderId: 'ord_1',
        method: 'COD',
        status: 'PENDING',
        amount: '1299.00',
        createdAt: new Date('2026-12-28T10:00:00.000Z'),
      },
    ],
  };

  const mockDb = {
    order: {
      async findMany(args) {
        captured.findManyArgs = args;
        return [sampleListRow];
      },
      async count(args) {
        captured.countArgs = args;
        return 1;
      },
      async findFirst(args) {
        captured.findFirstArgs = args;
        return sampleFullRow;
      },
    },
  };

  const listResult = await listAdminOrders({ page: 1, limit: 15 }, { db: mockDb });

  // Verify lean list query select
  assert.ok(captured.findManyArgs?.select, 'Expected listAdminOrders to pass a select clause');
  assert.equal(captured.findManyArgs.select.id, true);
  assert.equal(captured.findManyArgs.select.orderNumber, true);
  assert.equal(captured.findManyArgs.select.totalAmount, true);
  assert.equal(captured.findManyArgs.select.orderStatus, true);
  assert.equal(captured.findManyArgs.select.paymentStatus, true);
  assert.equal(captured.findManyArgs.select.paymentMethod, true);
  assert.equal(captured.findManyArgs.select.shippingAddress, true);
  assert.equal(captured.findManyArgs.select.createdAt, true);
  assert.deepEqual(captured.findManyArgs.select.user, {
    select: { id: true, name: true, email: true },
  });
  assert.deepEqual(captured.findManyArgs.select.items, {
    select: { quantity: true },
  });

  // Heavy detail fields must not be fetched for list rows
  assert.equal(captured.findManyArgs.select.payments, undefined);
  assert.equal(captured.findManyArgs.select.notes, undefined);
  assert.equal(captured.findManyArgs.select.subtotal, undefined);
  assert.equal(captured.findManyArgs.select.shippingCost, undefined);
  assert.equal(captured.findManyArgs.select.discount, undefined);
  assert.equal(captured.findManyArgs.select.items.select.customizationSnapshot, undefined);

  // Verify list response retains required summary fields and omits raw items / detail fields
  assert.equal(listResult.items.length, 1);
  const row = listResult.items[0];
  assert.equal(row.id, 'ord_1');
  assert.equal(row.orderNumber, 'JD-20261228-100001');
  assert.equal(row.totalAmount, '1299.00');
  assert.equal(row.orderStatus, 'SHIPPED');
  assert.equal(row.paymentStatus, 'PENDING');
  assert.equal(row.paymentMethod, 'COD');
  assert.equal(row.shippingAddress.fullName, 'Aarav Sharma');
  assert.deepEqual(row.customer, {
    id: 'usr_1',
    name: 'Aarav Sharma',
    email: 'aarav@example.com',
  });
  assert.equal(row.itemCount, 3);
  assert.equal(row.lineItemCount, 2);
  assert.deepEqual(row.allowedOrderTransitions, ['CANCELLED']);
  assert.deepEqual(row.allowedPaymentTransitions, ['PAID', 'FAILED']);
  assert.equal('items' in row, false);
  assert.equal('payments' in row, false);
  assert.equal('notes' in row, false);
  assert.equal('subtotal' in row, false);
  assert.equal('shippingCost' in row, false);
  assert.equal('discount' in row, false);

  // Verify getAdminOrder keeps full details
  const detail = await getAdminOrder('ord_1', { db: mockDb });
  assert.equal(captured.findFirstArgs.select.notes, true);
  assert.equal(captured.findFirstArgs.select.subtotal, true);
  assert.equal(captured.findFirstArgs.select.shippingCost, true);
  assert.equal(captured.findFirstArgs.select.discount, true);
  assert.deepEqual(captured.findFirstArgs.select.items, { orderBy: { id: 'asc' } });
  assert.deepEqual(captured.findFirstArgs.select.payments, { orderBy: { createdAt: 'desc' } });

  assert.equal(detail.itemCount, 3);
  assert.equal(detail.lineItemCount, 2);
  assert.equal(detail.items.length, 2);
  assert.deepEqual(detail.items[0].customizationSnapshot, {
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
    note: 'Birthday frame',
  });
  assert.equal(detail.payments.length, 1);
  assert.equal(detail.notes, 'Call before delivery');
  assert.equal(detail.customer.phone, '9876543210');
});

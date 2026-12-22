const { validateAddressFields } = require('./userValidator');

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_.:-]{4,128}$/;
const VALID_ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const VALID_PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'];
const VALID_PAYMENT_METHODS = ['COD', 'ONLINE'];
const VALID_ADMIN_SORTS = ['newest', 'oldest', 'total_desc', 'total_asc'];

function validateIdempotencyKeyInput(body, req) {
  const errors = [];
  const rawBodyKey = body?.idempotencyKey;
  const rawHeaderKey = req && typeof req.get === 'function' ? req.get('idempotency-key') : undefined;

  let bodyKey = null;
  if (rawBodyKey !== undefined && rawBodyKey !== null) {
    if (typeof rawBodyKey !== 'string') {
      errors.push({ field: 'idempotencyKey', message: 'Invalid checkout idempotency key.' });
      return errors;
    }
    bodyKey = rawBodyKey.trim();
    if (!bodyKey || !IDEMPOTENCY_KEY_REGEX.test(bodyKey)) {
      errors.push({
        field: 'idempotencyKey',
        message: 'Checkout idempotency key must be 4-128 URL-safe characters.',
      });
      return errors;
    }
  }

  let headerKey = null;
  if (rawHeaderKey !== undefined && rawHeaderKey !== null) {
    if (typeof rawHeaderKey !== 'string') {
      errors.push({ field: 'idempotencyKey', message: 'Invalid Idempotency-Key header.' });
      return errors;
    }
    headerKey = rawHeaderKey.trim();
    if (!headerKey || !IDEMPOTENCY_KEY_REGEX.test(headerKey)) {
      errors.push({
        field: 'idempotencyKey',
        message: 'Idempotency-Key header must be 4-128 URL-safe characters.',
      });
      return errors;
    }
  }

  if (bodyKey && headerKey && bodyKey !== headerKey) {
    errors.push({
      field: 'idempotencyKey',
      message: 'Conflicting idempotency keys in request header and body.',
    });
  }

  return errors;
}

function validateCheckout(body, req) {
  const errors = [];
  errors.push(...validateIdempotencyKeyInput(body, req));

  const hasAddressId = body.addressId !== undefined && body.addressId !== null && String(body.addressId).trim() !== '';
  const hasInlineAddress = body.address !== undefined && body.address !== null && typeof body.address === 'object';

  if (!hasAddressId && !hasInlineAddress) {
    errors.push({
      field: 'addressId',
      message: 'Please select a delivery address or provide a new shipping address.',
    });
  }

  if (hasInlineAddress && !hasAddressId) {
    errors.push(...validateAddressFields(body.address, 'address'));
  }

  const paymentMethod = String(body.paymentMethod || 'COD').trim().toUpperCase();
  if (paymentMethod === 'ONLINE') {
    errors.push({
      field: 'paymentMethod',
      message: 'Online payment is currently disabled until payment gateway integration. Please use Cash on Delivery.',
    });
  } else if (paymentMethod !== 'COD') {
    errors.push({
      field: 'paymentMethod',
      message: 'Unsupported payment method. Only Cash on Delivery (COD) is currently enabled.',
    });
  }

  if (body.notes !== undefined && body.notes !== null && String(body.notes).length > 500) {
    errors.push({ field: 'notes', message: 'Order notes must be 500 characters or less.' });
  }

  return errors;
}

function validateAdminOrderListQuery(_body, req) {
  const errors = [];
  const q = req?.query || {};

  if (q.page !== undefined && q.page !== '') {
    const pageNum = Number(q.page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive integer.' });
    }
  }

  if (q.limit !== undefined && q.limit !== '') {
    const limitNum = Number(q.limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 50) {
      errors.push({ field: 'limit', message: 'Limit must be between 1 and 50.' });
    }
  }

  if (q.search !== undefined && String(q.search).length > 100) {
    errors.push({ field: 'search', message: 'Search query must be 100 characters or less.' });
  }

  if (q.orderStatus !== undefined && String(q.orderStatus).trim() !== '') {
    const st = String(q.orderStatus).trim().toUpperCase();
    if (!VALID_ORDER_STATUSES.includes(st)) {
      errors.push({ field: 'orderStatus', message: `Invalid order status "${st}".` });
    }
  }

  if (q.paymentStatus !== undefined && String(q.paymentStatus).trim() !== '') {
    const ps = String(q.paymentStatus).trim().toUpperCase();
    if (!VALID_PAYMENT_STATUSES.includes(ps)) {
      errors.push({ field: 'paymentStatus', message: `Invalid payment status "${ps}".` });
    }
  }

  if (q.paymentMethod !== undefined && String(q.paymentMethod).trim() !== '') {
    const pm = String(q.paymentMethod).trim().toUpperCase();
    if (!VALID_PAYMENT_METHODS.includes(pm)) {
      errors.push({ field: 'paymentMethod', message: `Invalid payment method "${pm}".` });
    }
  }

  if (q.sort !== undefined && String(q.sort).trim() !== '') {
    const s = String(q.sort).trim();
    if (!VALID_ADMIN_SORTS.includes(s)) {
      errors.push({ field: 'sort', message: `Invalid sort option "${s}".` });
    }
  }

  let parsedStart = null;
  let parsedEnd = null;
  if (q.startDate !== undefined && String(q.startDate).trim() !== '') {
    const raw = String(q.startDate).trim();
    parsedStart = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00.000Z`) : new Date(raw);
    if (Number.isNaN(parsedStart.getTime())) {
      errors.push({ field: 'startDate', message: 'Invalid startDate format.' });
    }
  }
  if (q.endDate !== undefined && String(q.endDate).trim() !== '') {
    const raw = String(q.endDate).trim();
    parsedEnd = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59.999Z`) : new Date(raw);
    if (Number.isNaN(parsedEnd.getTime())) {
      errors.push({ field: 'endDate', message: 'Invalid endDate format.' });
    }
  }
  if (parsedStart && parsedEnd && !Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
    if (parsedStart.getTime() > parsedEnd.getTime()) {
      errors.push({ field: 'startDate', message: 'Start date cannot be after end date.' });
    }
  }

  return errors;
}

function validateAdminOrderStatusUpdate(body) {
  const errors = [];
  const nextStatus = body?.orderStatus !== undefined && body?.orderStatus !== null
    ? String(body.orderStatus).trim().toUpperCase()
    : '';
  if (!nextStatus || !VALID_ORDER_STATUSES.includes(nextStatus)) {
    errors.push({
      field: 'orderStatus',
      message: `Please provide a valid orderStatus (${VALID_ORDER_STATUSES.join(', ')}).`,
    });
  }
  return errors;
}

function validateAdminPaymentStatusUpdate(body) {
  const errors = [];
  const nextStatus = body?.paymentStatus !== undefined && body?.paymentStatus !== null
    ? String(body.paymentStatus).trim().toUpperCase()
    : '';
  if (!nextStatus || !VALID_PAYMENT_STATUSES.includes(nextStatus)) {
    errors.push({
      field: 'paymentStatus',
      message: `Please provide a valid paymentStatus (${VALID_PAYMENT_STATUSES.join(', ')}).`,
    });
  }

  if (body?.transactionId !== undefined && body?.transactionId !== null) {
    if (typeof body.transactionId !== 'string') {
      errors.push({ field: 'transactionId', message: 'Transaction reference ID must be a string.' });
    } else if (body.transactionId.trim().length > 100) {
      errors.push({
        field: 'transactionId',
        message: 'Transaction reference ID must be 100 characters or less.',
      });
    }
  }

  return errors;
}

module.exports = {
  validateCheckout,
  validateAdminOrderListQuery,
  validateAdminOrderStatusUpdate,
  validateAdminPaymentStatusUpdate,
};

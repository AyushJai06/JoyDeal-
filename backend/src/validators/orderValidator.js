const { validateAddressFields } = require('./userValidator');

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_.:-]{4,128}$/;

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

module.exports = { validateCheckout };

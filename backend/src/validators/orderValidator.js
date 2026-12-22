const { validateAddressFields } = require('./userValidator');

function validateCheckout(body) {
  const errors = [];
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

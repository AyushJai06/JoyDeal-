const { isCustomizationPublicId } = require('../services/uploadService');

const ALLOWED_ORIENTATIONS = ['PORTRAIT', 'LANDSCAPE', 'SQUARE'];

function isValidHttpUrl(value) {
  return /^https?:\/\/.+/i.test(String(value || '').trim());
}

function validateCustomizationPayload(customization, errors, { partial = false } = {}) {
  if (customization === undefined || customization === null) return;
  if (typeof customization !== 'object' || Array.isArray(customization)) {
    errors.push({ field: 'customization', message: 'customization must be an object.' });
    return;
  }

  if (!partial) {
    if (!customization.frameSize || String(customization.frameSize).trim().length === 0) {
      errors.push({
        field: 'customization.frameSize',
        message: 'Please specify a frame size for customized frames.',
      });
    }
  } else if (
    customization.frameSize !== undefined &&
    String(customization.frameSize).trim().length === 0
  ) {
    errors.push({
      field: 'customization.frameSize',
      message: 'frameSize cannot be empty.',
    });
  }

  if (
    customization.frameSize !== undefined &&
    String(customization.frameSize).trim().length > 60
  ) {
    errors.push({
      field: 'customization.frameSize',
      message: 'frameSize must be 60 characters or less.',
    });
  }

  if (
    customization.orientation !== undefined &&
    !ALLOWED_ORIENTATIONS.includes(String(customization.orientation).toUpperCase())
  ) {
    errors.push({
      field: 'customization.orientation',
      message: `orientation must be one of: ${ALLOWED_ORIENTATIONS.join(', ')}.`,
    });
  }

  if (
    customization.imageUrl !== undefined &&
    customization.imageUrl !== null &&
    String(customization.imageUrl).trim() !== '' &&
    !isValidHttpUrl(customization.imageUrl)
  ) {
    errors.push({
      field: 'customization.imageUrl',
      message: 'Customization imageUrl must be a valid http(s) URL.',
    });
  }

  if (
    customization.publicId !== undefined &&
    customization.publicId !== null &&
    String(customization.publicId).trim() !== '' &&
    !isCustomizationPublicId(String(customization.publicId).trim())
  ) {
    errors.push({
      field: 'customization.publicId',
      message: 'Invalid customization upload publicId.',
    });
  }

  if (
    customization.customText !== undefined &&
    customization.customText !== null &&
    String(customization.customText).length > 150
  ) {
    errors.push({
      field: 'customization.customText',
      message: 'Custom caption must be 150 characters or less.',
    });
  }

  if (
    customization.instructions !== undefined &&
    customization.instructions !== null &&
    String(customization.instructions).length > 500
  ) {
    errors.push({
      field: 'customization.instructions',
      message: 'Customer instructions must be 500 characters or less.',
    });
  }
}

function validateAddCartItem(body) {
  const errors = [];
  if (!body.productId || String(body.productId).trim().length === 0) {
    errors.push({ field: 'productId', message: 'productId is required.' });
  }

  if (body.variantId !== undefined && body.variantId !== null && String(body.variantId).trim() === '') {
    errors.push({ field: 'variantId', message: 'variantId cannot be empty when provided.' });
  }

  if (body.quantity !== undefined) {
    const qty = Number(body.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      errors.push({ field: 'quantity', message: 'Quantity must be an integer between 1 and 99.' });
    }
  }

  validateCustomizationPayload(body.customization, errors, { partial: false });
  return errors;
}

function validateUpdateCartItem(body) {
  const errors = [];
  if (body.quantity === undefined && body.customization === undefined) {
    errors.push({
      field: 'quantity',
      message: 'Provide quantity or customization fields to update.',
    });
  }

  if (body.quantity !== undefined) {
    const qty = Number(body.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      errors.push({ field: 'quantity', message: 'Quantity must be an integer between 1 and 99.' });
    }
  }

  validateCustomizationPayload(body.customization, errors, { partial: true });
  return errors;
}

module.exports = {
  ALLOWED_ORIENTATIONS,
  validateAddCartItem,
  validateUpdateCartItem,
};

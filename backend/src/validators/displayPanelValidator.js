const { isCloudinaryImageUrl, isDisplayPanelPublicId } = require('../config/displayPanel');

const TEXT_LIMITS = {
  title: 160,
  description: 1200,
  buttonText: 80,
  buttonUrl: 2048,
  altText: 255,
};

function isSafeButtonDestination(value) {
  const destination = String(value || '').trim();
  if (destination.startsWith('/') && !destination.startsWith('//')) return true;
  try {
    const url = new URL(destination);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function validateSlidePayload(body = {}) {
  const errors = [];
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
  const publicId = typeof body.publicId === 'string' ? body.publicId.trim() : '';

  if (!imageUrl || !isCloudinaryImageUrl(imageUrl)) {
    errors.push({ field: 'imageUrl', message: 'Upload a valid Cloudinary image before saving the slide.' });
  }
  if (!publicId || !isDisplayPanelPublicId(publicId)) {
    errors.push({ field: 'publicId', message: 'The uploaded image is not in the Joydeal display panel folder.' });
  }

  for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
    const value = body[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push({ field, message: `${field} must be text.` });
    } else if (typeof value === 'string' && value.trim().length > maxLength) {
      errors.push({ field, message: `${field} must be ${maxLength} characters or less.` });
    }
  }

  const buttonText = typeof body.buttonText === 'string' ? body.buttonText.trim() : '';
  const buttonUrl = typeof body.buttonUrl === 'string' ? body.buttonUrl.trim() : '';
  if (Boolean(buttonText) !== Boolean(buttonUrl)) {
    errors.push({
      field: 'buttonUrl',
      message: 'Button text and destination must both be provided, or both be left blank.',
    });
  } else if (buttonUrl && !isSafeButtonDestination(buttonUrl)) {
    errors.push({
      field: 'buttonUrl',
      message: 'Button destination must be a site path or an http(s) URL.',
    });
  }

  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: 'isActive must be a boolean.' });
  }
  if (
    body.displayOrder !== undefined &&
    (!Number.isInteger(Number(body.displayOrder)) || Number(body.displayOrder) < 0)
  ) {
    errors.push({ field: 'displayOrder', message: 'displayOrder must be a non-negative integer.' });
  }

  return errors;
}

function validateDisplayPanelStatus(body = {}) {
  if (typeof body.isActive === 'boolean') return [];
  return [{ field: 'isActive', message: 'isActive must be explicitly set to true or false.' }];
}

function validateDisplayPanelOrder(body = {}) {
  const ids = body.slideIds;
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !id.trim())) {
    return [{ field: 'slideIds', message: 'slideIds must be an array of slide IDs.' }];
  }
  if (new Set(ids).size !== ids.length) {
    return [{ field: 'slideIds', message: 'slideIds must not contain duplicates.' }];
  }
  return [];
}

module.exports = {
  validateSlidePayload,
  validateDisplayPanelStatus,
  validateDisplayPanelOrder,
  isSafeButtonDestination,
};

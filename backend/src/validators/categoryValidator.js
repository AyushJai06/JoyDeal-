const slugify = require('../utils/slugify');

const CATEGORY_NAME_MAX_LENGTH = 100;
const CATEGORY_SLUG_MAX_LENGTH = 120;
const CATEGORY_DESCRIPTION_MAX_LENGTH = 1000;
const CATEGORY_IMAGE_MAX_LENGTH = 2048;

function isSafeCategoryImageUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed.length > CATEGORY_IMAGE_MAX_LENGTH) {
    return false;
  }

  // Permit safe relative paths (e.g. /assets/category.jpg) while blocking protocol-relative // or control/whitespace chars
  if (trimmed.startsWith('/')) {
    return (
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/\\') &&
      !/[\s<>"'`\u0000-\u001f]/.test(trimmed)
    );
  }

  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function validateCategoryFields(body = {}, { requireName = false } = {}) {
  const errors = [];

  if (requireName) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2) {
      errors.push({ field: 'name', message: 'Category name must be at least 2 characters.' });
    } else if (name.length > CATEGORY_NAME_MAX_LENGTH) {
      errors.push({
        field: 'name',
        message: `Category name must be ${CATEGORY_NAME_MAX_LENGTH} characters or less.`,
      });
    }
  } else if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2) {
      errors.push({ field: 'name', message: 'Category name must be at least 2 characters.' });
    } else if (name.length > CATEGORY_NAME_MAX_LENGTH) {
      errors.push({
        field: 'name',
        message: `Category name must be ${CATEGORY_NAME_MAX_LENGTH} characters or less.`,
      });
    }
  }

  if (body.slug !== undefined) {
    if (typeof body.slug !== 'string' || body.slug.trim().length === 0) {
      errors.push({
        field: 'slug',
        message: 'Category slug must be a non-empty string.',
      });
    } else {
      const trimmedSlug = body.slug.trim();
      if (trimmedSlug.length > CATEGORY_SLUG_MAX_LENGTH) {
        errors.push({
          field: 'slug',
          message: `Category slug must be ${CATEGORY_SLUG_MAX_LENGTH} characters or less.`,
        });
      } else if (!slugify(trimmedSlug)) {
        errors.push({
          field: 'slug',
          message: 'Category slug must contain letters or numbers.',
        });
      }
    }
  }

  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string') {
      errors.push({ field: 'description', message: 'Category description must be text.' });
    } else if (body.description.trim().length > CATEGORY_DESCRIPTION_MAX_LENGTH) {
      errors.push({
        field: 'description',
        message: `Category description must be ${CATEGORY_DESCRIPTION_MAX_LENGTH} characters or less.`,
      });
    }
  }

  if (body.image !== undefined && body.image !== null) {
    if (typeof body.image !== 'string') {
      errors.push({ field: 'image', message: 'Category image must be a valid URL string.' });
    } else {
      const trimmedImage = body.image.trim();
      if (trimmedImage !== '' && !isSafeCategoryImageUrl(trimmedImage)) {
        errors.push({
          field: 'image',
          message: 'Category image must be a valid http(s) URL or safe leading-slash path.',
        });
      }
    }
  }

  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: 'isActive must be a boolean.' });
  }

  return errors;
}

function validateCreateCategory(body) {
  return validateCategoryFields(body, { requireName: true });
}

function validateUpdateCategory(body) {
  return validateCategoryFields(body, { requireName: false });
}

module.exports = {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_SLUG_MAX_LENGTH,
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  isSafeCategoryImageUrl,
  validateCreateCategory,
  validateUpdateCategory,
};

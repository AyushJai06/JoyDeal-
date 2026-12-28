const MAX_PRODUCT_IMAGES = 8;
const MAX_PRODUCT_VARIANTS = 50;
const MAX_PRODUCT_IDS_QUERY = 50;
const VARIANT_NAME_MAX_LENGTH = 60;
const VARIANT_VALUE_MAX_LENGTH = 80;
const PRODUCT_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

function isValidHttpUrl(value) {
  return /^https?:\/\/.+/i.test(String(value || '').trim());
}

function parseStrictNumericInput(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return NaN;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function parseProductIdsParam(rawIds) {
  if (rawIds === undefined) {
    return { provided: false, ids: [], error: null };
  }

  const rawSegments = Array.isArray(rawIds) ? rawIds : [rawIds];
  if (rawSegments.some((segment) => typeof segment !== 'string')) {
    return { provided: true, ids: [], error: 'ids query parameter must be text.' };
  }

  const tokens = rawSegments
    .flatMap((segment) => segment.split(','))
    .map((token) => token.trim());

  const nonEmpty = tokens.filter(Boolean);
  if (nonEmpty.length === 0) {
    return {
      provided: true,
      ids: [],
      error: 'ids query parameter must include at least one valid product ID.',
    };
  }

  const uniqueIds = Array.from(new Set(nonEmpty));
  if (uniqueIds.length > MAX_PRODUCT_IDS_QUERY) {
    return {
      provided: true,
      ids: [],
      error: `At most ${MAX_PRODUCT_IDS_QUERY} product IDs can be requested at once.`,
    };
  }

  for (const id of uniqueIds) {
    if (!PRODUCT_ID_REGEX.test(id)) {
      return {
        provided: true,
        ids: [],
        error: 'ids query parameter contains an invalid product ID format.',
      };
    }
  }

  return { provided: true, ids: uniqueIds, error: null };
}

function validateProductListQuery(_body, req) {
  const errors = [];
  const q = req?.query || {};

  if (q.ids !== undefined) {
    const parsed = parseProductIdsParam(q.ids);
    if (parsed.error) {
      errors.push({ field: 'ids', message: parsed.error });
    }
  }

  if (q.page !== undefined && q.page !== '') {
    const pageNum = Number(q.page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      errors.push({ field: 'page', message: 'page must be a positive integer.' });
    }
  }

  if (q.limit !== undefined && q.limit !== '') {
    const limitNum = Number(q.limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > MAX_PRODUCT_IDS_QUERY) {
      errors.push({
        field: 'limit',
        message: `limit must be an integer between 1 and ${MAX_PRODUCT_IDS_QUERY}.`,
      });
    }
  }

  return errors;
}

function validateVariantsArray(variants, errors) {
  if (variants === undefined) return;
  if (!Array.isArray(variants)) {
    errors.push({ field: 'variants', message: 'variants must be an array.' });
    return;
  }
  if (variants.length > MAX_PRODUCT_VARIANTS) {
    errors.push({
      field: 'variants',
      message: `A product can have at most ${MAX_PRODUCT_VARIANTS} variants.`,
    });
    return;
  }

  const seenPairs = new Set();
  variants.forEach((variant, index) => {
    if (!variant || typeof variant !== 'object' || Array.isArray(variant)) {
      errors.push({
        field: `variants[${index}]`,
        message: 'Each product variant must be an object.',
      });
      return;
    }

    const name = typeof variant.name === 'string' ? variant.name.trim() : '';
    const value = typeof variant.value === 'string' ? variant.value.trim() : '';

    if (!name) {
      errors.push({
        field: `variants[${index}].name`,
        message: `Variant #${index + 1} name is required.`,
      });
    } else if (name.length > VARIANT_NAME_MAX_LENGTH) {
      errors.push({
        field: `variants[${index}].name`,
        message: `Variant #${index + 1} name must be ${VARIANT_NAME_MAX_LENGTH} characters or less.`,
      });
    }

    if (!value) {
      errors.push({
        field: `variants[${index}].value`,
        message: `Variant #${index + 1} value is required.`,
      });
    } else if (value.length > VARIANT_VALUE_MAX_LENGTH) {
      errors.push({
        field: `variants[${index}].value`,
        message: `Variant #${index + 1} value must be ${VARIANT_VALUE_MAX_LENGTH} characters or less.`,
      });
    }

    if (name && value) {
      const pairKey = `${name.toLowerCase()}::${value.toLowerCase()}`;
      if (seenPairs.has(pairKey)) {
        errors.push({
          field: `variants[${index}]`,
          message: `Duplicate variant "${name}: ${value}". Each variant option must be unique.`,
        });
      }
      seenPairs.add(pairKey);
    }

    if (variant.additionalPrice !== undefined) {
      const additionalPrice = parseStrictNumericInput(variant.additionalPrice);
      if (!Number.isFinite(additionalPrice) || additionalPrice < 0) {
        errors.push({
          field: `variants[${index}].additionalPrice`,
          message: `Variant #${index + 1} additionalPrice must be a non-negative number.`,
        });
      }
    }

    if (variant.stock !== undefined) {
      const stock = parseStrictNumericInput(variant.stock);
      if (!Number.isInteger(stock) || stock < 0) {
        errors.push({
          field: `variants[${index}].stock`,
          message: `Variant #${index + 1} stock must be a non-negative integer.`,
        });
      }
    }
  });
}

function validateImagesArray(images, errors) {
  if (images === undefined) return;
  if (!Array.isArray(images)) {
    errors.push({ field: 'images', message: 'images must be an array.' });
    return;
  }
  if (images.length > MAX_PRODUCT_IMAGES) {
    errors.push({
      field: 'images',
      message: `A product can have at most ${MAX_PRODUCT_IMAGES} images.`,
    });
    return;
  }

  images.forEach((img, index) => {
    if (!img || typeof img !== 'object') {
      errors.push({ field: `images[${index}]`, message: 'Each product image must be an object.' });
      return;
    }
    if (!isValidHttpUrl(img.imageUrl)) {
      errors.push({
        field: `images[${index}].imageUrl`,
        message: `Image #${index + 1} must have a valid http/https imageUrl.`,
      });
    }
    if (img.altText !== undefined && img.altText !== null && String(img.altText).length > 255) {
      errors.push({
        field: `images[${index}].altText`,
        message: `Image #${index + 1} altText must be 255 characters or less.`,
      });
    }
    for (const intField of ['width', 'height', 'bytes', 'sortOrder']) {
      const val = img[intField];
      if (val !== undefined && val !== null && (!Number.isInteger(Number(val)) || Number(val) < 0)) {
        errors.push({
          field: `images[${index}].${intField}`,
          message: `Image #${index + 1} ${intField} must be a non-negative integer.`,
        });
      }
    }
  });
}

function validateTopLevelProductNumerics(payload, errors, { requirePrice = false } = {}) {
  let validatedPrice = NaN;

  if (requirePrice || payload.price !== undefined) {
    const priceNum = parseStrictNumericInput(payload.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      errors.push({ field: 'price', message: 'Price must be a positive number.' });
    } else {
      validatedPrice = priceNum;
    }
  }

  if (payload.discountPrice !== undefined && payload.discountPrice !== null) {
    const discountNum = parseStrictNumericInput(payload.discountPrice);
    if (!Number.isFinite(discountNum) || discountNum < 0) {
      errors.push({
        field: 'discountPrice',
        message: requirePrice
          ? 'Discount price must be a non-negative number less than regular price.'
          : 'Discount price must be a non-negative number.',
      });
    } else if (Number.isFinite(validatedPrice) && discountNum >= validatedPrice) {
      errors.push({
        field: 'discountPrice',
        message: requirePrice
          ? 'Discount price must be a non-negative number less than regular price.'
          : 'Discount price must be less than regular price.',
      });
    }
  }

  if (payload.stock !== undefined) {
    const stockNum = parseStrictNumericInput(payload.stock);
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      errors.push({ field: 'stock', message: 'Stock must be a non-negative integer.' });
    }
  }
}

function validateCreateProduct(body) {
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = [];
  if (!payload.name || String(payload.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters.' });
  }
  if (!payload.description || String(payload.description).trim().length < 10) {
    errors.push({ field: 'description', message: 'Product description must be at least 10 characters.' });
  }
  validateTopLevelProductNumerics(payload, errors, { requirePrice: true });
  if (!payload.sku || String(payload.sku).trim().length < 2) {
    errors.push({ field: 'sku', message: 'SKU is required.' });
  }
  if (!payload.categoryId || String(payload.categoryId).trim().length === 0) {
    errors.push({ field: 'categoryId', message: 'categoryId is required.' });
  }
  validateImagesArray(payload.images, errors);
  validateVariantsArray(payload.variants, errors);
  return errors;
}

function validateUpdateProduct(body) {
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = [];
  if (payload.name !== undefined && String(payload.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters.' });
  }
  if (payload.description !== undefined && String(payload.description).trim().length < 10) {
    errors.push({ field: 'description', message: 'Product description must be at least 10 characters.' });
  }
  validateTopLevelProductNumerics(payload, errors, { requirePrice: false });
  if (payload.sku !== undefined && String(payload.sku).trim().length < 2) {
    errors.push({ field: 'sku', message: 'SKU must be at least 2 characters.' });
  }
  if (payload.categoryId !== undefined && String(payload.categoryId).trim().length === 0) {
    errors.push({ field: 'categoryId', message: 'categoryId cannot be empty.' });
  }
  validateImagesArray(payload.images, errors);
  validateVariantsArray(payload.variants, errors);
  return errors;
}

module.exports = {
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_VARIANTS,
  MAX_PRODUCT_IDS_QUERY,
  parseProductIdsParam,
  validateProductListQuery,
  validateCreateProduct,
  validateUpdateProduct,
};

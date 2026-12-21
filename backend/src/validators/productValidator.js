const MAX_PRODUCT_IMAGES = 8;

function isValidHttpUrl(value) {
  return /^https?:\/\/.+/i.test(String(value || '').trim());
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

function validateCreateProduct(body) {
  const errors = [];
  if (!body.name || String(body.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters.' });
  }
  if (!body.description || String(body.description).trim().length < 10) {
    errors.push({ field: 'description', message: 'Product description must be at least 10 characters.' });
  }
  if (body.price === undefined || Number.isNaN(Number(body.price)) || Number(body.price) <= 0) {
    errors.push({ field: 'price', message: 'Price must be a positive number.' });
  }
  if (body.discountPrice !== undefined && body.discountPrice !== null && body.discountPrice !== '') {
    const dp = Number(body.discountPrice);
    if (Number.isNaN(dp) || dp < 0 || dp >= Number(body.price)) {
      errors.push({
        field: 'discountPrice',
        message: 'Discount price must be a non-negative number less than regular price.',
      });
    }
  }
  if (!body.sku || String(body.sku).trim().length < 2) {
    errors.push({ field: 'sku', message: 'SKU is required.' });
  }
  if (body.stock !== undefined && (!Number.isInteger(Number(body.stock)) || Number(body.stock) < 0)) {
    errors.push({ field: 'stock', message: 'Stock must be a non-negative integer.' });
  }
  if (!body.categoryId || String(body.categoryId).trim().length === 0) {
    errors.push({ field: 'categoryId', message: 'categoryId is required.' });
  }
  validateImagesArray(body.images, errors);
  return errors;
}

function validateUpdateProduct(body) {
  const errors = [];
  if (body.name !== undefined && String(body.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters.' });
  }
  if (body.description !== undefined && String(body.description).trim().length < 10) {
    errors.push({ field: 'description', message: 'Product description must be at least 10 characters.' });
  }
  if (body.price !== undefined && (Number.isNaN(Number(body.price)) || Number(body.price) <= 0)) {
    errors.push({ field: 'price', message: 'Price must be a positive number.' });
  }
  if (body.discountPrice !== undefined && body.discountPrice !== null && body.discountPrice !== '') {
    const dp = Number(body.discountPrice);
    if (Number.isNaN(dp) || dp < 0) {
      errors.push({ field: 'discountPrice', message: 'Discount price must be a non-negative number.' });
    } else if (body.price !== undefined && dp >= Number(body.price)) {
      errors.push({
        field: 'discountPrice',
        message: 'Discount price must be less than regular price.',
      });
    }
  }
  if (body.sku !== undefined && String(body.sku).trim().length < 2) {
    errors.push({ field: 'sku', message: 'SKU must be at least 2 characters.' });
  }
  if (body.stock !== undefined && (!Number.isInteger(Number(body.stock)) || Number(body.stock) < 0)) {
    errors.push({ field: 'stock', message: 'Stock must be a non-negative integer.' });
  }
  if (body.categoryId !== undefined && String(body.categoryId).trim().length === 0) {
    errors.push({ field: 'categoryId', message: 'categoryId cannot be empty.' });
  }
  validateImagesArray(body.images, errors);
  return errors;
}

module.exports = { MAX_PRODUCT_IMAGES, validateCreateProduct, validateUpdateProduct };

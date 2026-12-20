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
  return errors;
}

function validateUpdateProduct(body) {
  const errors = [];
  if (body.name !== undefined && String(body.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters.' });
  }
  if (body.price !== undefined && (Number.isNaN(Number(body.price)) || Number(body.price) <= 0)) {
    errors.push({ field: 'price', message: 'Price must be a positive number.' });
  }
  if (body.stock !== undefined && (!Number.isInteger(Number(body.stock)) || Number(body.stock) < 0)) {
    errors.push({ field: 'stock', message: 'Stock must be a non-negative integer.' });
  }
  return errors;
}

module.exports = { validateCreateProduct, validateUpdateProduct };

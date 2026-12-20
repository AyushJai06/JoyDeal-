function validateCreateCategory(body) {
  const errors = [];
  if (!body.name || String(body.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Category name must be at least 2 characters.' });
  }
  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: 'isActive must be a boolean.' });
  }
  return errors;
}

function validateUpdateCategory(body) {
  const errors = [];
  if (body.name !== undefined && String(body.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Category name must be at least 2 characters.' });
  }
  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: 'isActive must be a boolean.' });
  }
  return errors;
}

module.exports = { validateCreateCategory, validateUpdateCategory };

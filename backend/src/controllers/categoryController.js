const asyncHandler = require('../utils/asyncHandler');
const categoryService = require('../services/categoryService');

const getCategories = asyncHandler(async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true' && req.user?.role === 'ADMIN';
  const categories = await categoryService.listCategories({ includeInactive });
  res.status(200).json({ success: true, data: categories });
});

const getCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryBySlugOrId(req.params.slugOrId);
  res.status(200).json({ success: true, data: category });
});

const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.body);
  res.status(201).json({ success: true, message: 'Category created.', data: category });
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.params.id, req.body);
  res.status(200).json({ success: true, message: 'Category updated.', data: category });
});

const deleteCategory = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory(req.params.id);
  res.status(200).json({ success: true, message: 'Category deleted.', data: result });
});

module.exports = {
  getCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
};

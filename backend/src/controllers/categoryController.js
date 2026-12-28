const asyncHandler = require('../utils/asyncHandler');
const categoryService = require('../services/categoryService');
const { applyPublicEdgeCacheHeaders } = require('../utils/cacheHeaders');

const getCategories = asyncHandler(async (req, res) => {
  const categories = await categoryService.listCategories();
  res.status(200);
  applyPublicEdgeCacheHeaders(req, res);
  res.json({ success: true, data: categories });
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

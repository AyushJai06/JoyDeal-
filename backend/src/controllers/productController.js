const asyncHandler = require('../utils/asyncHandler');
const productService = require('../services/productService');
const { applyPublicEdgeCacheHeaders } = require('../utils/cacheHeaders');

const getProducts = asyncHandler(async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true' && req.user?.role === 'ADMIN';
  const hasIdsQuery = req.query.ids !== undefined;
  const result = await productService.listProducts({ ...req.query, includeInactive });
  res.status(200);
  applyPublicEdgeCacheHeaders(req, res, {
    forceNoStore: includeInactive || hasIdsQuery,
  });
  res.json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const getProduct = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySlugOrId(req.params.slugOrId);
  res.status(200).json({ success: true, data: product });
});

const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.body);
  res.status(201).json({ success: true, message: 'Product created.', data: product });
});

const updateProduct = asyncHandler(async (req, res) => {
  const { cloudinaryCleanup, ...product } = await productService.updateProduct(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Product updated.',
    data: product,
    cloudinaryCleanup,
  });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const result = await productService.deleteProduct(req.params.id);
  res.status(200).json({ success: true, message: 'Product deleted.', data: result });
});

module.exports = {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};

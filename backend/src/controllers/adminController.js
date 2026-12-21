const asyncHandler = require('../utils/asyncHandler');
const prisma = require('../config/prisma');
const productService = require('../services/productService');
const { uploadProductImageBuffer, deleteCloudinaryAssets } = require('../services/uploadService');

const getOverview = asyncHandler(async (_req, res) => {
  const [totalProducts, activeProducts, totalCategories, totalCustomers, totalOrders, lowStockProducts] =
    await Promise.all([
      prisma.product.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.category.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'CUSTOMER' } }),
      prisma.order.count(),
      prisma.product.findMany({
        where: { stock: { lte: 10 } },
        select: { id: true, name: true, sku: true, stock: true },
        orderBy: { stock: 'asc' },
        take: 10,
      }),
    ]);

  res.status(200).json({
    success: true,
    data: {
      totalProducts,
      activeProducts,
      totalCategories,
      totalCustomers,
      totalOrders,
      lowStockProducts,
    },
  });
});

const getAdminProducts = asyncHandler(async (req, res) => {
  const result = await productService.listProducts({ ...req.query, includeInactive: true });
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const uploadProductImage = asyncHandler(async (req, res) => {
  const asset = await uploadProductImageBuffer(req.file);
  res.status(201).json({
    success: true,
    message: 'Product image uploaded to Cloudinary.',
    data: asset,
  });
});

const cleanupProductUploads = asyncHandler(async (req, res) => {
  const publicIds = Array.isArray(req.body?.publicIds) ? req.body.publicIds.slice(0, 20) : [];
  const result = await deleteCloudinaryAssets(publicIds);
  res.status(200).json({
    success: true,
    message: 'Cloudinary cleanup completed.',
    data: result,
  });
});

module.exports = {
  getOverview,
  getAdminProducts,
  uploadProductImage,
  cleanupProductUploads,
};

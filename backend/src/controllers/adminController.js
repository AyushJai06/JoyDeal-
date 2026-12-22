const asyncHandler = require('../utils/asyncHandler');
const prisma = require('../config/prisma');
const productService = require('../services/productService');
const orderService = require('../services/orderService');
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

const getAdminOrders = asyncHandler(async (req, res) => {
  const result = await orderService.listAdminOrders(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const getAdminOrderById = asyncHandler(async (req, res) => {
  const order = await orderService.getAdminOrder(req.params.id);
  res.status(200).json({
    success: true,
    data: order,
  });
});

const updateAdminOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateAdminOrderStatus(req.params.id, req.body.orderStatus);
  res.status(200).json({
    success: true,
    message: `Order ${order.orderNumber} updated to ${order.orderStatus}.`,
    data: order,
  });
});

const updateAdminOrderPaymentStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateAdminOrderPaymentStatus(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: `Payment status for ${order.orderNumber} updated to ${order.paymentStatus}.`,
    data: order,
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
  getAdminOrders,
  getAdminOrderById,
  updateAdminOrderStatus,
  updateAdminOrderPaymentStatus,
  uploadProductImage,
  cleanupProductUploads,
};

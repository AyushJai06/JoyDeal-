const asyncHandler = require('../utils/asyncHandler');
const prisma = require('../config/prisma');
const productService = require('../services/productService');
const orderService = require('../services/orderService');
const inventoryService = require('../services/inventoryService');
const customerService = require('../services/customerService');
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
  const order = await orderService.updateAdminOrderStatus(req.params.id, req.body.orderStatus, req.user);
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

const getAdminInventory = asyncHandler(async (req, res) => {
  const result = await inventoryService.listAdminInventory(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    summary: result.summary,
    pagination: result.pagination,
  });
});

const getAdminInventoryHistory = asyncHandler(async (req, res) => {
  const result = await inventoryService.listInventoryHistory(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    historyTableReady: result.historyTableReady,
    pagination: result.pagination,
  });
});

const getAdminInventoryItem = asyncHandler(async (req, res) => {
  const result = await inventoryService.getAdminInventoryItem(req.params.id);
  res.status(200).json({
    success: true,
    data: result,
  });
});

const adjustAdminInventory = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustInventoryStock(req.params.id, req.body, req.user);
  res.status(200).json({
    success: true,
    message: 'Inventory stock updated successfully.',
    data: result,
  });
});

const getAdminCustomers = asyncHandler(async (req, res) => {
  const result = await customerService.listAdminCustomers(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    summary: result.summary,
    pagination: result.pagination,
  });
});

const getAdminCustomerById = asyncHandler(async (req, res) => {
  const result = await customerService.getAdminCustomer(req.params.id);
  res.status(200).json({
    success: true,
    data: result,
  });
});

const updateAdminCustomerStatus = asyncHandler(async (req, res) => {
  const result = await customerService.updateCustomerStatus(req.params.id, req.body, req.user);
  const label = result.customer.isActive ? 'activated' : 'deactivated';
  res.status(200).json({
    success: true,
    message: `Customer account ${result.customer.email} has been ${label}.`,
    data: result,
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
  getAdminInventory,
  getAdminInventoryHistory,
  getAdminInventoryItem,
  adjustAdminInventory,
  getAdminCustomers,
  getAdminCustomerById,
  updateAdminCustomerStatus,
  uploadProductImage,
  cleanupProductUploads,
};

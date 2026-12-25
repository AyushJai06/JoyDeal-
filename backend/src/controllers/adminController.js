const asyncHandler = require('../utils/asyncHandler');
const prisma = require('../config/prisma');
const categoryService = require('../services/categoryService');
const productService = require('../services/productService');
const orderService = require('../services/orderService');
const inventoryService = require('../services/inventoryService');
const customerService = require('../services/customerService');
const { uploadProductImageBuffer, deleteCloudinaryAssets } = require('../services/uploadService');

const getOverview = asyncHandler(async (_req, res) => {
  const [overview] = await prisma.$queryRaw`
    SELECT
      (SELECT COUNT(*)::int FROM "Product") AS "totalProducts",
      (SELECT COUNT(*)::int FROM "Product" WHERE "isActive" = true) AS "activeProducts",
      (SELECT COUNT(*)::int FROM "Category" WHERE "isActive" = true) AS "totalCategories",
      (SELECT COUNT(*)::int FROM "User" WHERE "role" = 'CUSTOMER') AS "totalCustomers",
      (SELECT COUNT(*)::int FROM "Order") AS "totalOrders",
      (
        SELECT COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'id', low_stock."id",
              'name', low_stock."name",
              'sku', low_stock."sku",
              'stock', low_stock."stock"
            ) ORDER BY low_stock."stock" ASC
          ),
          '[]'::jsonb
        )
        FROM (
          SELECT "id", "name", "sku", "stock"
          FROM "Product"
          WHERE "stock" <= 10
          ORDER BY "stock" ASC
          LIMIT 10
        ) AS low_stock
      ) AS "lowStockProducts"
  `;

  res.status(200).json({
    success: true,
    data: overview,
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

const getAdminCategories = asyncHandler(async (_req, res) => {
  const categories = await categoryService.listCategories({ includeInactive: true });
  res.status(200).json({ success: true, data: categories });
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
  getAdminCategories,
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

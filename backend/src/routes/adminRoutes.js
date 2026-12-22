const express = require('express');
const adminController = require('../controllers/adminController');
const validate = require('../middleware/validateMiddleware');
const {
  validateInventoryListQuery,
  validateAdjustInventory,
  validateInventoryHistoryQuery,
} = require('../validators/inventoryValidator');
const { authenticate, authorizeAdmin } = require('../middleware/authMiddleware');
const { uploadSingleProductImage, validateUploadedImage } = require('../middleware/uploadMiddleware');
const { notImplemented } = require('../controllers/placeholderController');
const {
  validateAdminOrderListQuery,
  validateAdminOrderStatusUpdate,
  validateAdminPaymentStatusUpdate,
} = require('../validators/orderValidator');

const router = express.Router();

// Strictly protect all admin API routes
router.use(authenticate, authorizeAdmin);

// Real PostgreSQL-backed overview metrics & admin catalog listing
router.get('/overview', adminController.getOverview);
router.get('/products', adminController.getAdminProducts);

// Real PostgreSQL-backed admin order & payment management
router.get('/orders', validate(validateAdminOrderListQuery), adminController.getAdminOrders);
router.get('/orders/:id', adminController.getAdminOrderById);
router.patch('/orders/:id/status', validate(validateAdminOrderStatusUpdate), adminController.updateAdminOrderStatus);
router.patch(
  '/orders/:id/payment-status',
  validate(validateAdminPaymentStatusUpdate),
  adminController.updateAdminOrderPaymentStatus
);

// Secure server-side Cloudinary product image upload & cleanup
router.post(
  '/uploads/product-image',
  uploadSingleProductImage,
  validateUploadedImage,
  adminController.uploadProductImage
);
router.post('/uploads/cleanup', adminController.cleanupProductUploads);

// Admin Inventory Management
router.get('/inventory', validate(validateInventoryListQuery), adminController.getAdminInventory);
router.get(
  '/inventory/history',
  validate(validateInventoryHistoryQuery),
  adminController.getAdminInventoryHistory
);
router.get('/inventory/:id', adminController.getAdminInventoryItem);
router.patch(
  '/inventory/:id/adjust',
  validate(validateAdjustInventory),
  adminController.adjustAdminInventory
);

// Honest placeholders for upcoming admin modules
router.all('/customers*', notImplemented('Admin Customer Management'));

module.exports = router;

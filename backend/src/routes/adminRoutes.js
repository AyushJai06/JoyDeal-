const express = require('express');
const adminController = require('../controllers/adminController');
const validate = require('../middleware/validateMiddleware');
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

// Honest placeholders for upcoming admin modules
router.all('/customers*', notImplemented('Admin Customer Management'));
router.all('/inventory*', notImplemented('Admin Inventory Adjustments'));

module.exports = router;

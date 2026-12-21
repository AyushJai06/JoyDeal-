const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticate, authorizeAdmin } = require('../middleware/authMiddleware');
const { uploadSingleProductImage, validateUploadedImage } = require('../middleware/uploadMiddleware');
const { notImplemented } = require('../controllers/placeholderController');

const router = express.Router();

// Strictly protect all admin API routes
router.use(authenticate, authorizeAdmin);

// Real PostgreSQL-backed overview metrics & admin catalog listing
router.get('/overview', adminController.getOverview);
router.get('/products', adminController.getAdminProducts);

// Secure server-side Cloudinary product image upload & cleanup
router.post(
  '/uploads/product-image',
  uploadSingleProductImage,
  validateUploadedImage,
  adminController.uploadProductImage
);
router.post('/uploads/cleanup', adminController.cleanupProductUploads);

// Honest placeholders for upcoming admin modules
router.all('/orders*', notImplemented('Admin Order Management'));
router.all('/customers*', notImplemented('Admin Customer Management'));
router.all('/inventory*', notImplemented('Admin Inventory Adjustments'));

module.exports = router;

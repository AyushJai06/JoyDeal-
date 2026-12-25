const express = require('express');
const adminController = require('../controllers/adminController');
const validate = require('../middleware/validateMiddleware');
const {
  validateInventoryListQuery,
  validateAdjustInventory,
  validateInventoryHistoryQuery,
} = require('../validators/inventoryValidator');
const {
  validateCustomerListQuery,
  validateCustomerStatusUpdate,
} = require('../validators/customerValidator');
const { authenticate, authorizeAdmin } = require('../middleware/authMiddleware');
const { uploadSingleProductImage, validateUploadedImage } = require('../middleware/uploadMiddleware');
const displayPanelController = require('../controllers/displayPanelController');
const {
  validateSlidePayload,
  validateDisplayPanelStatus,
  validateDisplayPanelOrder,
} = require('../validators/displayPanelValidator');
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
router.get('/categories', adminController.getAdminCategories);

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

// Display Panel uploads use the shared validated Cloudinary stream and a scoped folder.
router.post(
  '/uploads/display-panel-image',
  uploadSingleProductImage,
  validateUploadedImage,
  displayPanelController.uploadDisplayPanelImage
);
router.post('/uploads/display-panel-cleanup', displayPanelController.cleanupDisplayPanelUploads);

// Homepage Display Panel slide management.
router.get('/display-panel/slides', displayPanelController.getAdminSlides);
router.post(
  '/display-panel/slides',
  validate(validateSlidePayload),
  displayPanelController.createSlide
);
router.put(
  '/display-panel/slides/order',
  validate(validateDisplayPanelOrder),
  displayPanelController.reorderSlides
);
router.put(
  '/display-panel/slides/:id',
  validate(validateSlidePayload),
  displayPanelController.updateSlide
);
router.patch(
  '/display-panel/slides/:id/status',
  validate(validateDisplayPanelStatus),
  displayPanelController.setSlideActive
);
router.delete('/display-panel/slides/:id', displayPanelController.deleteSlide);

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

// Admin Customer Management
router.get('/customers', validate(validateCustomerListQuery), adminController.getAdminCustomers);
router.get('/customers/:id', adminController.getAdminCustomerById);
router.patch(
  '/customers/:id/status',
  validate(validateCustomerStatusUpdate),
  adminController.updateAdminCustomerStatus
);

module.exports = router;

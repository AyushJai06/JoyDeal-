const express = require('express');
const cartController = require('../controllers/cartController');
const validate = require('../middleware/validateMiddleware');
const { authenticate } = require('../middleware/authMiddleware');
const { customizationUploadRateLimiter } = require('../middleware/rateLimitMiddleware');
const { uploadSingleProductImage, validateUploadedImage } = require('../middleware/uploadMiddleware');
const { validateAddCartItem, validateUpdateCartItem } = require('../validators/cartValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', cartController.getCart);
router.post(
  '/customization-image',
  customizationUploadRateLimiter,
  uploadSingleProductImage,
  validateUploadedImage,
  cartController.uploadCustomizationImage
);
router.post('/customization-image/cleanup', cartController.cleanupCustomizationImage);
router.post('/items', validate(validateAddCartItem), cartController.addItem);
router.patch('/items/:itemId', validate(validateUpdateCartItem), cartController.updateItem);
router.delete('/items/:itemId', cartController.removeItem);
router.delete('/', cartController.clearCart);

module.exports = router;

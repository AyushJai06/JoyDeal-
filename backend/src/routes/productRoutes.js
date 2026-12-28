const express = require('express');
const productController = require('../controllers/productController');
const validate = require('../middleware/validateMiddleware');
const { authenticate, optionalAuthenticate, authorizeAdmin } = require('../middleware/authMiddleware');
const {
  validateProductListQuery,
  validateCreateProduct,
  validateUpdateProduct,
} = require('../validators/productValidator');

const router = express.Router();

// Public catalog endpoints
router.get('/', optionalAuthenticate, validate(validateProductListQuery), productController.getProducts);
router.get('/:slugOrId', productController.getProduct);

// Admin-only CRUD endpoints
router.post(
  '/',
  authenticate,
  authorizeAdmin,
  validate(validateCreateProduct),
  productController.createProduct
);
router.put(
  '/:id',
  authenticate,
  authorizeAdmin,
  validate(validateUpdateProduct),
  productController.updateProduct
);
router.delete('/:id', authenticate, authorizeAdmin, productController.deleteProduct);

module.exports = router;

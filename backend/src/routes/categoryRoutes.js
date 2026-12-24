const express = require('express');
const categoryController = require('../controllers/categoryController');
const validate = require('../middleware/validateMiddleware');
const { authenticate, optionalAuthenticate, authorizeAdmin } = require('../middleware/authMiddleware');
const { validateCreateCategory, validateUpdateCategory } = require('../validators/categoryValidator');

const router = express.Router();

// Public category endpoints (optionalAuthenticate enables admin includeInactive queries safely)
router.get('/', optionalAuthenticate, categoryController.getCategories);
router.get('/:slugOrId', categoryController.getCategory);

// Admin-only CRUD endpoints
router.post(
  '/',
  authenticate,
  authorizeAdmin,
  validate(validateCreateCategory),
  categoryController.createCategory
);
router.put(
  '/:id',
  authenticate,
  authorizeAdmin,
  validate(validateUpdateCategory),
  categoryController.updateCategory
);
router.delete('/:id', authenticate, authorizeAdmin, categoryController.deleteCategory);

module.exports = router;

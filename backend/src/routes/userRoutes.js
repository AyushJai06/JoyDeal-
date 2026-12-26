const express = require('express');
const userController = require('../controllers/userController');
const validate = require('../middleware/validateMiddleware');
const { authenticate } = require('../middleware/authMiddleware');
const { validateAddress, validateUpdateProfile } = require('../validators/userValidator');

const router = express.Router();

router.use(authenticate);

// Customer profile management
router.get('/profile', userController.getProfile);
router.patch('/profile', validate(validateUpdateProfile), userController.updateProfile);
router.put('/profile', validate(validateUpdateProfile), userController.updateProfile);

// Delivery addresses for authenticated customer
router.get('/addresses', userController.listAddresses);
router.post('/addresses', validate(validateAddress), userController.createAddress);
router.put('/addresses/:id', validate(validateAddress), userController.updateAddress);
router.delete('/addresses/:id', userController.deleteAddress);

module.exports = router;

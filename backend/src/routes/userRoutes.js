const express = require('express');
const userController = require('../controllers/userController');
const validate = require('../middleware/validateMiddleware');
const { authenticate } = require('../middleware/authMiddleware');
const { validateAddress } = require('../validators/userValidator');
const { notImplemented } = require('../controllers/placeholderController');

const router = express.Router();

router.use(authenticate);

// Delivery addresses for authenticated customer
router.get('/addresses', userController.listAddresses);
router.post('/addresses', validate(validateAddress), userController.createAddress);
router.put('/addresses/:id', validate(validateAddress), userController.updateAddress);
router.delete('/addresses/:id', userController.deleteAddress);

router.all('*', notImplemented('Users / Profile Management'));

module.exports = router;

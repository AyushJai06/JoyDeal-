const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authMiddleware');
const { notImplemented } = require('../controllers/placeholderController');

const router = express.Router();

router.use(authenticate);

router.get('/methods', paymentController.getPaymentMethods);
router.all('*', notImplemented('Online Payment Gateway'));

module.exports = router;

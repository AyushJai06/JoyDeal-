const express = require('express');
const orderController = require('../controllers/orderController');
const validate = require('../middleware/validateMiddleware');
const { authenticate } = require('../middleware/authMiddleware');
const { validateCheckout } = require('../validators/orderValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', orderController.listOrders);
router.get('/:orderNumberOrId', orderController.getOrder);
router.post('/', validate(validateCheckout), orderController.createOrder);
router.patch('/:id/cancel', orderController.cancelOrder);

module.exports = router;

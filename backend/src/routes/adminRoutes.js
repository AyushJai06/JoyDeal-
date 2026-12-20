const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticate, authorizeAdmin } = require('../middleware/authMiddleware');
const { notImplemented } = require('../controllers/placeholderController');

const router = express.Router();

// Strictly protect all admin API routes
router.use(authenticate, authorizeAdmin);

// Real PostgreSQL-backed overview metrics
router.get('/overview', adminController.getOverview);

// Honest placeholders for upcoming admin modules
router.all('/orders*', notImplemented('Admin Order Management'));
router.all('/customers*', notImplemented('Admin Customer Management'));
router.all('/inventory*', notImplemented('Admin Inventory Adjustments'));

module.exports = router;

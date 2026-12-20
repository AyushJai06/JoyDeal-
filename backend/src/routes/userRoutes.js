const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { notImplemented } = require('../controllers/placeholderController');

const router = express.Router();

router.use(authenticate);
router.all('*', notImplemented('Users / Profile & Addresses'));

module.exports = router;

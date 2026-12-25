const express = require('express');
const displayPanelController = require('../controllers/displayPanelController');

const router = express.Router();

// Public storefront endpoint; only active slides are returned by the service.
router.get('/slides', displayPanelController.getPublicSlides);

module.exports = router;

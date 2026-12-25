const express = require('express');
const authController = require('../controllers/authController');
const validate = require('../middleware/validateMiddleware');
const { authenticate } = require('../middleware/authMiddleware');
const { loginRateLimiters, registerRateLimiter } = require('../middleware/rateLimitMiddleware');
const { validateRegister, validateLogin } = require('../validators/authValidator');

const router = express.Router();

router.post('/register', registerRateLimiter, validate(validateRegister), authController.register);
router.post('/login', ...loginRateLimiters, validate(validateLogin), authController.login);
router.get('/me', authenticate, authController.getMe);

module.exports = router;

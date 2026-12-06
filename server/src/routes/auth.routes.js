
const express = require('express');

const {
  register,
  login,
  getMe,
} = require('../controllers/auth.controller');

const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Public endpoints
router.post('/register', register);
router.post('/login', login);

// Protected endpoint
router.get('/me', requireAuth, getMe);

module.exports = router;

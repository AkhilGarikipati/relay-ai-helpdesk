
const express = require('express');

const {
  register,
  login,
  getMe,
} = require('../controllers/auth.controller');

const { requireAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * @openapi
 * tags:
 *   - name: Authentication
 *     description: User registration and authentication
 */

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags: [Authentication]
 *     summary: Register a new customer
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name:
 *                 type: string
 *                 example: Test Customer
 *               email:
 *                 type: string
 *                 example: test@relay.test
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 12
 *     responses:
 *       201:
 *         description: Customer created with JWT
 *       400:
 *         description: Invalid input
 *       409:
 *         description: Email already registered
 */
router.post('/register', register);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Authentication]
 *     summary: Sign in with email and password
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 example: admin@relay.test
 *               password:
 *                 type: string
 *                 format: password
 *     responses:
 *       200:
 *         description: Returns the authenticated user and JWT
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *                     user:
 *                       type: object
 *                       properties:
 *                         id: { type: string }
 *                         name: { type: string }
 *                         email: { type: string }
 *                         role: { type: string }
 *       400:
 *         description: Invalid input
 *       401:
 *         description: Invalid email or password
 */
router.post('/login', login);

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     tags: [Authentication]
 *     summary: Get the current authenticated user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Current user information
 *       401:
 *         description: Missing, invalid or expired token
 */
router.get('/me', requireAuth, getMe);

module.exports = router;

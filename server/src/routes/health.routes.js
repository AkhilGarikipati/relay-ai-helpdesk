const express = require('express');
const { getHealth } = require('../controllers/health.controller');

const router = express.Router();

/**
 * @openapi
 * /api/health:
 *   get:
 *     tags: [System]
 *     summary: Check that the API and database are running
 *     security: []
 *     responses:
 *       200:
 *         description: API is up
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               data: { status: ok, db: connected, uptimeSeconds: 42 }
 */
router.get('/', getHealth);

module.exports = router;

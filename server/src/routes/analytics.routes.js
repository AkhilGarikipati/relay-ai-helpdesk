const express = require('express');
const { getAnalytics } = require('../controllers/analytics.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ROLES } = require('../constants');

const router = express.Router();

/**
 * @openapi
 * /api/analytics:
 *   get:
 *     tags: [Analytics]
 *     summary: Get ticket analytics
 *     description: Returns ticket statistics for administrators.
 *     responses:
 *       200:
 *         description: Analytics retrieved successfully
 *       401:
 *         description: Not signed in
 *       403:
 *         description: Access denied
 */

// Only administrators can access analytics.
router.get(
  '/',
  requireAuth,
  requireRole(ROLES.ADMIN),
  getAnalytics
);

module.exports = router;
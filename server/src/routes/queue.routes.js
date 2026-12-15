const router = require('express').Router();

const { requireAuth, requireRole } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');
const { ROLES } = require('../constants');
const queueController = require('../controllers/queue.controller');

router.use(requireAuth);
router.use(requireRole(ROLES.AGENT, ROLES.ADMIN));

/**
 * @openapi
 * /api/queue:
 *   get:
 *     tags: [Agent Queue]
 *     summary: Get tickets in the agent queue
 *     parameters:
 *       - in: query
 *         name: filter
 *         schema:
 *           type: string
 *           enum: [unclaimed, mine, overdue]
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Agent queue retrieved
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Agent or admin access required
 */
router.get('/', queueController.getQueue);

/**
 * @openapi
 * /api/queue/{id}/claim:
 *   post:
 *     tags: [Agent Queue]
 *     summary: Claim an unassigned ticket
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Ticket successfully claimed
 *       400:
 *         description: Invalid ticket ID
 *       404:
 *         description: Ticket not found
 *       409:
 *         description: Ticket already claimed
 */
router.post('/:id/claim', validateObjectId('id'), queueController.claimTicket);

module.exports = router;

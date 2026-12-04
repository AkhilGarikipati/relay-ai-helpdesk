const router = require('express').Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');
const { CUSTOMER, ADMIN } = require('../constants').ROLES;
const c = require('../controllers/ticket.controller');
const { readUpload } = require('../services/ticketFiles');
const ApiError = require('../utils/ApiError');

router.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production' && process.env.USE_MOCK_AUTH === 'true') {
    return next(new ApiError(503, 'Ticket authentication is not configured.'));
  }
  next();
});
router.use(requireAuth);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.param('id', validateObjectId('id'));
router.param('fileId', validateObjectId('fileId'));

/**
 * @openapi
 * /api/tickets:
 *   get:
 *     tags: [Tickets]
 *     summary: List visible tickets with status filtering and pagination
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [open, in_progress, resolved, closed] } }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 50 } }
 *     responses:
 *       '200': { description: Ticket list with pagination metadata }
 *   post:
 *     tags: [Tickets]
 *     summary: Create a ticket as a customer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [subject, description]
 *             properties:
 *               subject: { type: string, maxLength: 150 }
 *               description: { type: string, maxLength: 5000 }
 *               escalate: { type: boolean }
 *     responses:
 *       '201': { description: Created ticket }
 *       '400': { description: Invalid fields }
 */
router.get('/', c.list);
router.post('/', requireRole(CUSTOMER), c.create);

/**
 * @openapi
 * /api/tickets/{id}:
 *   parameters:
 *     - { in: path, name: id, required: true, schema: { type: string } }
 *   get:
 *     tags: [Tickets]
 *     summary: Read a visible ticket and conversation
 *     responses:
 *       '200': { description: Ticket and messages }
 *       '404': { description: Ticket unavailable }
 *   patch:
 *     tags: [Tickets]
 *     summary: Update allowed ticket details or change status
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               subject: { type: string, maxLength: 150 }
 *               description: { type: string, maxLength: 5000 }
 *               status: { type: string, enum: [open, in_progress, resolved, closed] }
 *     responses:
 *       '200': { description: Updated ticket }
 *       '409': { description: Ticket state conflict }
 *   delete:
 *     tags: [Tickets]
 *     summary: Delete an unclaimed open own ticket or delete as admin
 *     responses:
 *       '204': { description: Deleted }
 */
router.get('/:id', c.detail);
router.patch('/:id', c.update);
router.delete('/:id', requireRole(CUSTOMER, ADMIN), c.remove);

/**
 * @openapi
 * /api/tickets/{id}/rating:
 *   post:
 *     tags: [Tickets]
 *     summary: Rate an owned, resolved ticket once
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [score]
 *             properties:
 *               score: { type: integer, minimum: 1, maximum: 5 }
 *               comment: { type: string, maxLength: 1000 }
 *     responses:
 *       '200': { description: Rated ticket }
 *       '409': { description: Rating unavailable }
 */
router.post('/:id/rating', requireRole(CUSTOMER), c.rate);

/**
 * @openapi
 * /api/tickets/{id}/attachments:
 *   post:
 *     tags: [Tickets]
 *     summary: Upload a PNG, JPEG, GIF or WebP image up to 5 MB
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file: { type: string, format: binary }
 *     responses:
 *       '201': { description: Ticket with new attachment }
 *       '400': { description: Invalid upload }
 * /api/tickets/{id}/attachments/{fileId}:
 *   get:
 *     tags: [Tickets]
 *     summary: Download an attachment on a visible ticket
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: path, name: fileId, required: true, schema: { type: string } }
 *     responses:
 *       '200': { description: Image bytes }
 *       '404': { description: Attachment unavailable }
 */
router.post('/:id/attachments', c.prepareUpload, readUpload, c.attachment);
router.get('/:id/attachments/:fileId', c.readAttachment);

module.exports = router;

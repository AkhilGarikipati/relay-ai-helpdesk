// TEMPLATE MODULE: copy this pattern for your own routes. DELETE before final submission.
// Shows: Swagger docs for each endpoint, requireAuth for the whole router,
// requireRole per endpoint, and validateObjectId on :id routes.
const express = require('express');
const {
  listExamples,
  getExample,
  createExample,
  updateExample,
  deleteExample,
} = require('../controllers/example.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');
const { ROLES } = require('../constants');

const router = express.Router();

/**
 * @openapi
 * tags:
 *   - name: Examples
 *     description: TEMPLATE module that shows the project's patterns. Delete before submission.
 * components:
 *   schemas:
 *     Example:
 *       type: object
 *       properties:
 *         _id: { type: string }
 *         title: { type: string, example: My first example }
 *         body: { type: string }
 *         createdBy: { type: string }
 *         createdAt: { type: string, format: date-time }
 *         updatedAt: { type: string, format: date-time }
 *     ExampleInput:
 *       type: object
 *       required: [title]
 *       properties:
 *         title: { type: string, maxLength: 120, example: My first example }
 *         body: { type: string, maxLength: 2000, example: Created from Swagger }
 */

// Every endpoint below requires a signed-in user
router.use(requireAuth);

/**
 * @openapi
 * /api/examples:
 *   get:
 *     tags: [Examples]
 *     summary: List examples (any signed-in role)
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: One page of examples, newest first
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data: { type: array, items: { $ref: '#/components/schemas/Example' } }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *   post:
 *     tags: [Examples]
 *     summary: Create an example (agent or admin only)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ExampleInput' }
 *     responses:
 *       201:
 *         description: Created
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/Example' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/', listExamples);
router.post('/', requireRole(ROLES.AGENT, ROLES.ADMIN), createExample);

/**
 * @openapi
 * /api/examples/{id}:
 *   get:
 *     tags: [Examples]
 *     summary: Get one example
 *     parameters:
 *       - $ref: '#/components/parameters/IdParam'
 *     responses:
 *       200: { description: The example }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   patch:
 *     tags: [Examples]
 *     summary: Update an example (its creator or an admin)
 *     parameters:
 *       - $ref: '#/components/parameters/IdParam'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ExampleInput' }
 *     responses:
 *       200: { description: Updated }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   delete:
 *     tags: [Examples]
 *     summary: Delete an example (admin only)
 *     parameters:
 *       - $ref: '#/components/parameters/IdParam'
 *     responses:
 *       204: { description: Deleted }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', validateObjectId('id'), getExample);
router.patch('/:id', validateObjectId('id'), requireRole(ROLES.AGENT, ROLES.ADMIN), updateExample);
router.delete('/:id', validateObjectId('id'), requireRole(ROLES.ADMIN), deleteExample);

module.exports = router;

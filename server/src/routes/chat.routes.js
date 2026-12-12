// AI chat routes, mounted at /api/chat. Owner: Akhil.
const express = require('express');
const { chat } = require('../controllers/chat.controller');
const { requireAuth } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');

const router = express.Router();

// Every endpoint requires a signed-in user.
router.use(requireAuth);

// Each question can call two paid-or-limited APIs (embeddings and the LLM), so keep it fair
const chatLimit = rateLimit({
  max: 20,
  windowMs: 10 * 60 * 1000,
  message:
    "You've asked a lot of questions in a short time. Please wait a few minutes, or talk to a person.",
});

/**
 * @openapi
 * tags:
 *   - name: AI chat
 *     description: The AI assistant that answers from the knowledge base
 *
 * components:
 *   schemas:
 *     ChatCitation:
 *       type: object
 *       description: A knowledge-base excerpt the answer used (same shape as Message.citations)
 *       properties:
 *         document: { type: string, description: KBDocument id }
 *         chunk: { type: string, description: KBChunk id }
 *         title: { type: string, example: Resetting your password }
 *         snippet: { type: string, description: The start of the excerpt, up to about 200 characters }
 */

/**
 * @openapi
 * /api/chat:
 *   post:
 *     tags: [AI chat]
 *     summary: Ask the AI assistant (the answer streams back as Server-Sent Events)
 *     description: |
 *       Any signed-in user, up to 20 requests per 10 minutes. The assistant answers only from
 *       knowledge-base documents that are ready, and lists the excerpts it used. Nothing is stored.
 *
 *       The response is `text/event-stream`. Each event is an `event:` line and one `data:` line of JSON:
 *
 *       | Event | Data | When |
 *       |---|---|---|
 *       | `token` | `{ "text": "..." }` | A piece of the answer. Append them in order. |
 *       | `sources` | array of ChatCitation | After the answer. Empty when no excerpt was used. |
 *       | `done` | `{ "noAnswer": false }` | Last event on success. `noAnswer: true` means nothing in the knowledge base answered the question, so offer "Talk to a person". |
 *       | `error` | `{ "code": "rate_limited", "message": "..." }` | Last event on failure. `code` is `rate_limited`, `not_configured`, `blocked` or `unavailable`; `message` is safe to show. |
 *
 *       Lines starting with `:` are keep-alive comments; ignore them. Invalid input, missing
 *       sign-in and the rate limit are ordinary JSON errors (400, 401, 429) sent before any event.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               message:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 2000
 *                 example: How do I reset my password?
 *               history:
 *                 type: array
 *                 maxItems: 10
 *                 description: Earlier turns of this conversation, oldest first (optional)
 *                 items:
 *                   type: object
 *                   required: [role, content]
 *                   additionalProperties: false
 *                   properties:
 *                     role: { type: string, enum: [user, assistant] }
 *                     content: { type: string, minLength: 1, maxLength: 2000 }
 *     responses:
 *       200:
 *         description: The answer as a stream of Server-Sent Events
 *         content:
 *           text/event-stream:
 *             schema:
 *               type: string
 *             example: |
 *               event: token
 *               data: {"text":"Open the sign-in page and choose Forgot password."}
 *
 *               event: sources
 *               data: [{"document":"6b1c...","chunk":"6b1d...","title":"Resetting your password","snippet":"If you have forgotten your Relay password..."}]
 *
 *               event: done
 *               data: {"noAnswer":false}
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       429:
 *         description: Too many questions in a short time (see the Retry-After header)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 */
router.post('/', chatLimit, chat);

module.exports = router;

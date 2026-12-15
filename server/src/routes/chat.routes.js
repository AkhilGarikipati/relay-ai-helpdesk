// AI chat routes, mounted at /api/chat. Owner: Akhil.
const express = require('express');
const { chat, escalate, resolve } = require('../controllers/chat.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const { CUSTOMER } = require('../constants').ROLES;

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

// Escalations will start AI triage (another LLM call), so cap tickets made from chats too.
// Shared by escalate and resolve; far above what one customer needs.
const ticketLimit = rateLimit({
  max: 10,
  windowMs: 10 * 60 * 1000,
  message: "You've sent a lot of conversations in a short time. Please wait a few minutes and try again.",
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
 *     ChatConversationRequest:
 *       type: object
 *       required: [messages]
 *       properties:
 *         messages:
 *           type: array
 *           minItems: 1
 *           maxItems: 20
 *           description: The whole chat, oldest first. At least one message must have role "user".
 *           items:
 *             type: object
 *             required: [role, content]
 *             additionalProperties: false
 *             properties:
 *               role: { type: string, enum: [user, assistant] }
 *               content: { type: string, minLength: 1, maxLength: 2000 }
 *               sources:
 *                 type: array
 *                 maxItems: 10
 *                 description: Assistant messages only. The "sources" event of that answer.
 *                 items:
 *                   type: object
 *                   required: [document]
 *                   additionalProperties: false
 *                   properties:
 *                     document: { type: string, description: KBDocument id }
 *                     chunk: { type: string, description: KBChunk id }
 *                     title: { type: string, maxLength: 150 }
 *                     snippet: { type: string, maxLength: 300 }
 *       example:
 *         messages:
 *           - { role: user, content: How do I reset my password? }
 *           - role: assistant
 *             content: Open the sign-in page and choose Forgot password.
 *             sources:
 *               - { document: 6b1c0f9e8d7a6b5c4d3e2f10, chunk: 6b1c0f9e8d7a6b5c4d3e2f11, title: Resetting your password, snippet: If you have forgotten your Relay password... }
 *     ChatTicket:
 *       type: object
 *       properties:
 *         id: { type: string, example: 6b1c0f9e8d7a6b5c4d3e2f20 }
 *         subject: { type: string, example: How do I reset my password? }
 *         status: { type: string, enum: [open, resolved] }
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

/**
 * @openapi
 * /api/chat/escalate:
 *   post:
 *     tags: [AI chat]
 *     summary: Talk to a person (turns the chat into an open ticket)
 *     description: |
 *       Customers only. Creates an open ticket with `escalatedAt` set, the same way
 *       `POST /api/tickets` does, and saves the conversation on it as messages in order:
 *       customer lines as `customer` messages, assistant lines as `ai` messages with their
 *       sources as citations. None of them are internal.
 *
 *       The subject is the customer's first message, cut to 150 characters at a word boundary.
 *       The description is the first message plus a short summary of the chat (up to 5,000
 *       characters). The customer cannot set any other field.
 *
 *       Duplicates: if the same customer sends the same conversation again within 10 seconds (a
 *       double click or a retry), no second ticket is created and the first one is returned with
 *       200. "The same" means every message has the same role and text, in the same order; sources
 *       are not compared. A different conversation that starts with the same question creates a
 *       new ticket. Up to 10 requests per 10 minutes, shared with `/api/chat/resolve`.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ChatConversationRequest' }
 *     responses:
 *       201:
 *         description: Ticket created (status "open")
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/ChatTicket' }
 *       200: { description: The same conversation was just sent; the ticket created then is returned }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409:
 *         description: The same conversation was just marked as solved
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       429:
 *         description: Too many conversations sent in a short time (see the Retry-After header)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 */
router.post('/escalate', requireRole(CUSTOMER), ticketLimit, escalate);

/**
 * @openapi
 * /api/chat/resolve:
 *   post:
 *     tags: [AI chat]
 *     summary: This solved it (saves the chat as a ticket resolved by the AI)
 *     description: |
 *       Customers only. Same request, subject, description, saved messages and duplicate rule
 *       as `/api/chat/escalate`, but the ticket is created already resolved: status "resolved",
 *       `resolvedByAI` true, `resolvedAt` now, no `escalatedAt`. The conversation must contain at
 *       least one assistant message.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ChatConversationRequest' }
 *     responses:
 *       201:
 *         description: Ticket created (status "resolved")
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/ChatTicket' }
 *       200: { description: The same conversation was just sent; the ticket created then is returned }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409:
 *         description: The same conversation was just sent to a person
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       429:
 *         description: Too many conversations sent in a short time (see the Retry-After header)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 */
router.post('/resolve', requireRole(CUSTOMER), ticketLimit, resolve);

module.exports = router;

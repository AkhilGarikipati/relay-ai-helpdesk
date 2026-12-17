// Knowledge-base routes, mounted at /api/kb. Owner: Akhil.
const express = require('express');
const multer = require('multer');
const {
  uploadDocument,
  listDocuments,
  getDocument,
  deleteDocument,
} = require('../controllers/kb.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');
const ApiError = require('../utils/ApiError');
const { ROLES } = require('../constants');
const { MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB } = require('../services/ingestion.service');

const router = express.Router();

// Every endpoint requires an administrator.
router.use(requireAuth);
router.use(requireRole(ROLES.ADMIN));

// The file stays in memory only while it is ingested; it is never written to disk.
const parseUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1, fields: 5, fieldSize: 2048 },
  defParamCharset: 'utf8', // keep non-English file names readable
}).single('file');

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: `The file is larger than ${MAX_FILE_SIZE_MB} MB.`,
  LIMIT_FILE_COUNT: 'Upload one file at a time.',
  LIMIT_UNEXPECTED_FILE: 'Send one file in a field named "file".',
  LIMIT_FIELD_VALUE: 'The title is too long.',
};

// Upload problems are mistakes in the request, so they become 400s instead of 500s.
function handleUpload(req, res, next) {
  parseUpload(req, res, (err) => {
    if (!err) return next();
    return next(
      new ApiError(
        400,
        UPLOAD_ERRORS[err.code] || 'The upload could not be read. Send it as multipart/form-data.',
      ),
    );
  });
}

/**
 * @openapi
 * tags:
 *   - name: Knowledge base
 *     description: Documents the AI assistant answers from (administrators only)
 *
 * components:
 *   schemas:
 *     KnowledgeBaseDocument:
 *       type: object
 *       properties:
 *         id: { type: string }
 *         title: { type: string, maxLength: 150 }
 *         originalFileName: { type: string, example: getting-started.md }
 *         fileUrl:
 *           type: string
 *           example: ''
 *           description: Always empty. Files are not stored after ingestion; only their text chunks are kept.
 *         mimeType: { type: string, enum: [application/pdf, text/markdown, text/plain] }
 *         size: { type: integer, description: File size in bytes }
 *         status: { type: string, enum: [processing, ready, failed] }
 *         chunkCount: { type: integer, description: Number of searchable chunks (0 until ready) }
 *         errorMessage:
 *           type: string
 *           nullable: true
 *           description: Why ingestion failed. Only set when status is failed.
 *         uploadedBy:
 *           type: object
 *           nullable: true
 *           properties:
 *             id: { type: string }
 *             name: { type: string }
 *         createdAt: { type: string, format: date-time }
 *         updatedAt: { type: string, format: date-time }
 */

/**
 * @openapi
 * /api/kb/documents:
 *   post:
 *     tags: [Knowledge base]
 *     summary: Upload a PDF, Markdown or text document
 *     description: >
 *       Accepts .pdf (application/pdf), .md/.markdown and .txt files up to 5 MB.
 *       Responds 201 straight away with status "processing". The text is then extracted, split
 *       into chunks and embedded in the background; poll GET /api/kb/documents/{id} until the
 *       status is "ready" or "failed" (with errorMessage). The file itself is not stored.
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               title:
 *                 type: string
 *                 maxLength: 150
 *                 description: Defaults to the file name
 *     responses:
 *       201:
 *         description: Document created; ingestion runs in the background
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/KnowledgeBaseDocument'
 *       400:
 *         description: Missing file, wrong type, empty, larger than 5 MB, or not a real PDF/text file
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/documents', handleUpload, uploadDocument);

/**
 * @openapi
 * /api/kb/documents:
 *   get:
 *     tags: [Knowledge base]
 *     summary: List knowledge-base documents, newest first
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: One page of documents with their status and chunk count
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/KnowledgeBaseDocument'
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/documents', listDocuments);

/**
 * @openapi
 * /api/kb/documents/{id}:
 *   get:
 *     tags: [Knowledge base]
 *     summary: Get one document (use it to check ingestion status)
 *     parameters:
 *       - $ref: '#/components/parameters/IdParam'
 *     responses:
 *       200:
 *         description: The document
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/KnowledgeBaseDocument'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/documents/:id', validateObjectId('id'), getDocument);

/**
 * @openapi
 * /api/kb/documents/{id}:
 *   delete:
 *     tags: [Knowledge base]
 *     summary: Delete a document and all of its chunks
 *     description: The assistant stops using the document immediately.
 *     parameters:
 *       - $ref: '#/components/parameters/IdParam'
 *     responses:
 *       204: { description: Deleted }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.delete('/documents/:id', validateObjectId('id'), deleteDocument);

module.exports = router;

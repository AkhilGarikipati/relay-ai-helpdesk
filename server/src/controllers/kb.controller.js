// Knowledge-base documents. Owner: Akhil.
// Admin-only: the role check lives in kb.routes.js. Every admin manages the same knowledge base,
// so there is no per-user ownership check here.
const KBDocument = require('../models/KBDocument');
const KBChunk = require('../models/KBChunk');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { sendSuccess } = require('../utils/response');
const {
  validateUpload,
  ingestDocument,
  failStaleDocuments,
} = require('../services/ingestion.service');

const TITLE_MAX_LENGTH = 150; // same as KBDocument.title

// What the API returns for a document. Never includes chunks or embeddings.
function publicDocument(doc) {
  const uploader = doc.uploadedBy;
  return {
    id: doc._id.toString(),
    title: doc.title,
    originalFileName: doc.originalFileName,
    fileUrl: doc.fileUrl || '', // files are not stored after ingestion, so this stays empty
    mimeType: doc.mimeType,
    size: doc.size,
    status: doc.status,
    chunkCount: doc.chunkCount,
    errorMessage: doc.errorMessage || null,
    uploadedBy: uploader?.name ? { id: uploader._id.toString(), name: uploader.name } : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

// POST /api/kb/documents (multipart: file, title?)
const uploadDocument = asyncHandler(async (req, res) => {
  const { extension, mimeType } = validateUpload(req.file);

  const { title } = pick(req.body, ['title']);
  if (title !== undefined && typeof title !== 'string') {
    throw new ApiError(400, 'Title must be text');
  }
  if (title && title.trim().length > TITLE_MAX_LENGTH) {
    throw new ApiError(400, `Title must be ${TITLE_MAX_LENGTH} characters or fewer`);
  }

  const fileName = req.file.originalname.trim();
  const doc = await KBDocument.create({
    title: title?.trim() || fileName.slice(0, TITLE_MAX_LENGTH),
    originalFileName: fileName,
    mimeType,
    size: req.file.size,
    uploadedBy: req.user.id,
  });
  await doc.populate('uploadedBy', 'name');

  sendSuccess(res, publicDocument(doc), 201);

  // Not awaited: the admin gets the 201 straight away and the list shows "processing".
  // ingestDocument catches its own errors and marks the document as failed.
  ingestDocument(doc._id, req.file.buffer, extension);
});

// GET /api/kb/documents?page=&limit=
const listDocuments = asyncHandler(async (req, res) => {
  await failStaleDocuments();

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [docs, total] = await Promise.all([
    KBDocument.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('uploadedBy', 'name'),
    KBDocument.countDocuments(),
  ]);

  sendSuccess(res, docs.map(publicDocument), 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

// GET /api/kb/documents/:id
const getDocument = asyncHandler(async (req, res) => {
  await failStaleDocuments();

  const doc = await KBDocument.findById(req.params.id).populate('uploadedBy', 'name');
  if (!doc) throw new ApiError(404, 'Document not found');

  sendSuccess(res, publicDocument(doc));
});

// DELETE /api/kb/documents/:id
const deleteDocument = asyncHandler(async (req, res) => {
  const doc = await KBDocument.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Document not found');

  // Chunks first, so a failure never leaves chunks the assistant could still answer from
  await KBChunk.deleteMany({ document: doc._id });
  await doc.deleteOne();

  res.status(204).end();
});

module.exports = {
  uploadDocument,
  listDocuments,
  getDocument,
  deleteDocument,
};

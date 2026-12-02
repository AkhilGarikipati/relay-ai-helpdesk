// DRAFT SCHEMA: one uploaded knowledge-base file (PDF/Markdown). Owner: Akhil.
// The file is split into many KBChunk documents for vector search.
const mongoose = require('mongoose');
const { KB_DOC_STATUS } = require('../constants');

const kbDocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 150 },
    originalFileName: String,
    fileUrl: String,
    mimeType: String,
    size: Number,
    status: {
      type: String,
      enum: Object.values(KB_DOC_STATUS),
      default: KB_DOC_STATUS.PROCESSING,
      index: true,
    },
    chunkCount: { type: Number, default: 0 },
    errorMessage: String, // why ingestion failed, shown to the admin
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model('KBDocument', kbDocumentSchema);

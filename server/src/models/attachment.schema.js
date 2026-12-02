// Reusable sub-schema for uploaded files (ticket screenshots, message attachments).
// Not a model on its own: it is embedded inside Ticket and Message.
const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: String, // Cloudinary id, needed to delete the file later
    fileName: String,
    mimeType: String,
    size: Number, // bytes
  },
  { _id: false },
);

module.exports = attachmentSchema;

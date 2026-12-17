const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  ticket: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true, index: true },
  fileName: { type: String, required: true },
  mimeType: { type: String, required: true },
  bytes: Buffer,
  cloudId: String,
  format: String,
}, { timestamps: true });

module.exports = mongoose.model('TicketFile', schema);

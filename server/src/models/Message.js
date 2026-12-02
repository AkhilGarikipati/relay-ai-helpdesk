// DRAFT SCHEMA: one document per chat message on a ticket (customer, agent, AI or system).
// Shared by Akhil (AI messages + citations) and Aman (live chat).
const mongoose = require('mongoose');
const attachmentSchema = require('./attachment.schema');
const { SENDER_TYPE } = require('../constants');

const citationSchema = new mongoose.Schema(
  {
    document: { type: mongoose.Schema.Types.ObjectId, ref: 'KBDocument' },
    chunk: { type: mongoose.Schema.Types.ObjectId, ref: 'KBChunk' },
    title: String,
    snippet: String,
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    ticket: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true, index: true },
    senderType: { type: String, enum: Object.values(SENDER_TYPE), required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null for AI/system
    body: { type: String, required: [true, 'Message cannot be empty'], trim: true, maxlength: 5000 },
    citations: [citationSchema], // knowledge-base sources the AI used
    attachments: [attachmentSchema],
    // Internal notes and unsent AI drafts: visible to agents/admins only, never to the customer
    isInternal: { type: Boolean, default: false },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Message', messageSchema);

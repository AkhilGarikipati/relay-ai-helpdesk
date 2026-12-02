// DRAFT SCHEMA: agree on fields at the Phase 0 meeting, then treat as a shared contract.
// Owner after the meeting: Mingzhi. Akhil writes aiTriage, Aman reads it for the queue.
// Change it only with a heads-up in the group chat.
const mongoose = require('mongoose');
const attachmentSchema = require('./attachment.schema');
const { TICKET_STATUS, TICKET_PRIORITY } = require('../constants');

const ticketSchema = new mongoose.Schema(
  {
    subject: { type: String, required: [true, 'Subject is required'], trim: true, maxlength: 150 },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: 5000,
    },
    status: {
      type: String,
      enum: Object.values(TICKET_STATUS),
      default: TICKET_STATUS.OPEN,
      index: true,
    },
    priority: {
      type: String,
      enum: Object.values(TICKET_PRIORITY),
      default: TICKET_PRIORITY.MEDIUM,
    },
    category: { type: String, trim: true, default: 'general' },

    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // null = unclaimed. Claim it atomically:
    //   Ticket.findOneAndUpdate({ _id, assignedAgent: null }, { assignedAgent: agentId, ... }, { new: true })
    // If that returns null, another agent got there first -> respond 409.
    assignedAgent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },

    attachments: [attachmentSchema],

    // Filled in by the AI triage service (Akhil)
    aiTriage: {
      category: String,
      priority: { type: String, enum: Object.values(TICKET_PRIORITY) },
      sentiment: { type: String, enum: ['positive', 'neutral', 'negative'] },
      summary: String,
      triagedAt: Date,
    },
    resolvedByAI: { type: Boolean, default: false }, // true when the bot solved it without a human
    escalatedAt: Date, // when the customer asked for a person

    slaDueAt: Date, // set from SLA rules (Aman)
    resolvedAt: Date,

    rating: {
      score: { type: Number, min: 1, max: 5 },
      comment: { type: String, maxlength: 1000 },
    },
  },
  { timestamps: true },
);

// Speeds up the agent queue query: open tickets, oldest first.
// Note: priority is a string, so sorting it alphabetically is wrong. Map it to a number when sorting.
ticketSchema.index({ status: 1, assignedAgent: 1, createdAt: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);

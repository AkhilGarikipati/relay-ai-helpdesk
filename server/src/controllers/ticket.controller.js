const Ticket = require('../models/Ticket');
const Message = require('../models/Message');
const TicketFile = require('../models/TicketFile');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ROLES, TICKET_STATUS, TICKET_PRIORITY, SENDER_TYPE } = require('../constants');
const { computeSlaDueAt } = require('../services/sla.service');
const files = require('../services/ticketFiles');
const notify = require('../services/ticketMail');
const { getIO } = require('../services/socket');

const { CUSTOMER, AGENT, ADMIN } = ROLES;
const { OPEN, IN_PROGRESS, RESOLVED, CLOSED } = TICKET_STATUS;

const transitions = {
  [OPEN]: [IN_PROGRESS, CLOSED],
  [IN_PROGRESS]: [RESOLVED],
  [RESOLVED]: [IN_PROGRESS, CLOSED],
  [CLOSED]: [],
};

function access(user) {
  if (user.role === CUSTOMER) return { customer: user.id };
  if (user.role === AGENT) return { assignedAgent: user.id };
  return {};
}

async function load(req) {
  const query = req.user.role === AGENT
    ? {
        _id: req.params.id,
        $or: [
          { assignedAgent: req.user.id },
          { assignedAgent: null, status: OPEN },
        ],
      }
    : { _id: req.params.id, ...access(req.user) };

  const ticket = await Ticket.findOne(query);
  if (!ticket) throw new ApiError(404, 'Ticket not found.');
  return ticket;
}

function textField(body, key, maxLength) {
  const value = body?.[key];
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new ApiError(400, `${key} must have 1 to ${maxLength} characters.`);
  }
  return value.trim();
}

const create = asyncHandler(async (req, res) => {
  const subject = textField(req.body, 'subject', 150);
  const description = textField(req.body, 'description', 5000);
  const { priority = TICKET_PRIORITY.MEDIUM } = req.body;
  if (!Object.values(TICKET_PRIORITY).includes(priority)) {
    throw new ApiError(400, 'Priority must be urgent, high, medium or low.');
  }
  const createdAt = new Date();
  const ticket = await Ticket.create({
    subject,
    description,
    customer: req.user.id,
    priority,
    createdAt,
    slaDueAt: computeSlaDueAt(priority, createdAt),
    ...(req.body.escalate === true && { escalatedAt: createdAt }),
  });
  void notify(ticket, 'created');
  sendSuccess(res, ticket, 201);
});

const list = asyncHandler(async (req, res) => {
  const query = access(req.user);
  if (req.query.status !== undefined) {
    if (!Object.values(TICKET_STATUS).includes(req.query.status)) throw new ApiError(400, 'Unknown status.');
    query.status = req.query.status;
  }
  const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 100000);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 10, 1), 50);
  const [tickets, total] = await Promise.all([
    Ticket.find(query).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Ticket.countDocuments(query),
  ]);
  const latest = await Message.aggregate([
    { $match: { ticket: { $in: tickets.map(({ _id }) => _id) }, isInternal: { $ne: true }, senderType: { $ne: SENDER_TYPE.SYSTEM } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: '$ticket', body: { $first: '$body' } } },
  ]);
  const replies = new Map(latest.map(({ _id, body }) => [String(_id), body]));
  sendSuccess(res, tickets.map((ticket) => ({
    ...ticket, latestReply: replies.get(String(ticket._id))?.slice(0, 160) || '',
  })), 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

const detail = asyncHandler(async (req, res) => {
  const ticket = await load(req);
  const query = { ticket: ticket.id };
  if (req.user.role === CUSTOMER) query.isInternal = { $ne: true };
  const messages = await Message.find(query).sort({ createdAt: 1, _id: 1 }).lean();
  sendSuccess(res, { ticket, messages });
});

const update = asyncHandler(async (req, res) => {
  const ticket = await load(req);
  const updates = {};
  const body = req.body || {};
  if ('subject' in body || 'description' in body) {
    if (ticket.status !== OPEN || ticket.assignedAgent) throw new ApiError(409, 'Details can only be edited before claiming.');
    if ('subject' in body) updates.subject = textField(body, 'subject', 150);
    if ('description' in body) updates.description = textField(body, 'description', 5000);
  }
  if ('status' in body && body.status !== ticket.status) {
    if (req.user.role === CUSTOMER && body.status !== CLOSED) throw new ApiError(403, 'Customers can close a ticket.');
    if (!transitions[ticket.status].includes(body.status)) throw new ApiError(409, 'That status change is not available.');
    updates.status = body.status;
    if (body.status === RESOLVED) updates.resolvedAt = new Date();
    if (body.status === IN_PROGRESS) updates.resolvedAt = null;
  }
  if (!Object.keys(updates).length) throw new ApiError(400, 'No ticket changes were supplied.');
  const saved = await Ticket.findOneAndUpdate(
    { _id: ticket.id, status: ticket.status, assignedAgent: ticket.assignedAgent, ...access(req.user) },
    { $set: updates }, { new: true, runValidators: true },
  );
  if (!saved) throw new ApiError(409, 'Ticket changed. Refresh and try again.');
  if (updates.status) {
    try {
      await Message.create({
        ticket: saved.id, senderType: SENDER_TYPE.SYSTEM, sender: req.user.id,
        body: `Status changed to ${saved.status.replaceAll('_', ' ')}.`,
      });
    } catch (error) {
      console.error('Ticket history event:', error.message);
    }
    void notify(saved, 'updated');
  }
  sendSuccess(res, saved);
});

const remove = asyncHandler(async (req, res) => {
  const ticket = await load(req);
  const constraints = req.user.role === ADMIN ? {} : { status: OPEN, assignedAgent: null };
  const removed = await Ticket.findOneAndDelete({ _id: ticket.id, ...access(req.user), ...constraints });
  if (!removed) throw new ApiError(409, 'Only unclaimed open tickets can be deleted.');
  const attached = await TicketFile.find({ ticket: removed.id });
  const cleanup = await Promise.allSettled([
    Message.deleteMany({ ticket: removed.id }), ...attached.map((file) => files.remove(file)),
  ]);
  for (const result of cleanup) if (result.status === 'rejected') console.error('Ticket cleanup:', result.reason.message);
  res.status(204).end();
});

const rate = asyncHandler(async (req, res) => {
  const ticket = await load(req);
  const { score, comment = '' } = req.body || {};
  if (!Number.isInteger(score) || score < 1 || score > 5 || typeof comment !== 'string' || comment.length > 1000) {
    throw new ApiError(400, 'Use a whole score from 1 to 5 and a comment up to 1000 characters.');
  }
  const saved = await Ticket.findOneAndUpdate({
    _id: ticket.id, customer: req.user.id,
    $or: [{ status: RESOLVED }, { status: CLOSED, resolvedAt: { $type: 'date' } }],
    'rating.score': { $exists: false },
  }, { $set: { rating: { score, comment: comment.trim() } } }, { new: true, runValidators: true });
  if (!saved) throw new ApiError(409, 'Only a resolved ticket can be rated, once.');
  sendSuccess(res, saved);
});

const attachment = asyncHandler(async (req, res) => {
  const ticket = req.ticket;
  const file = await files.store(ticket.id, req.file);
  try {
    const saved = await Ticket.findOneAndUpdate(
      { _id: ticket.id, ...access(req.user), status: { $in: [OPEN, IN_PROGRESS] }, $expr: {
        $lt: [{ $size: { $ifNull: ['$attachments', []] } }, 10],
      } },
      { $push: { attachments: {
        url: `/api/tickets/${ticket.id}/attachments/${file.id}`, publicId: file.cloudId,
        fileName: file.fileName, mimeType: file.mimeType, size: req.file.size,
      } } }, { new: true, runValidators: true },
    );
    if (!saved) throw new ApiError(409, 'Uploads require an active ticket with fewer than 10 attachments.');
    sendSuccess(res, saved, 201);
  } catch (error) {
    await files.remove(file).catch((cleanupError) => console.error('Ticket upload cleanup:', cleanupError.message));
    throw error;
  }
});

const prepareUpload = asyncHandler(async (req, res, next) => {
  req.ticket = await load(req);
  next();
});

const readAttachment = asyncHandler(async (req, res) => {
  const ticket = await load(req);
  const file = await TicketFile.findOne({ _id: req.params.fileId, ticket: ticket.id });
  if (!file || !ticket.attachments.some(({ url }) => url.endsWith(`/attachments/${file.id}`))) {
    throw new ApiError(404, 'Attachment not found.');
  }
  await files.send(file, res);
});


const reply = asyncHandler(async (req, res) => {
  const ticket = await load(req);

  if (![OPEN, IN_PROGRESS].includes(ticket.status)) {
    throw new ApiError(409, 'Cannot reply to a closed or resolved ticket.');
  }

  if (
    req.user.role === AGENT &&
    String(ticket.assignedAgent) !== String(req.user.id)
  ) {
    throw new ApiError(409, 'Claim this ticket before replying.');
  }

  if (![AGENT, ADMIN].includes(req.user.role)) {
    throw new ApiError(403, 'Only agents can reply.');
  }

  const body = textField(req.body, 'body', 5000);
  const isInternal = req.body.isInternal === true;

  const message = await Message.create({
    ticket: ticket.id,
    senderType: SENDER_TYPE.AGENT,
    sender: req.user.id,
    body,
    isInternal,
  });

  const io = getIO();
  if (io) {
    const room = `ticket:${ticket.id}`;
    if (isInternal) {
      io.to(`${room}:agents`).emit('ticket:internal-note', { ticketId: ticket.id });
    } else {
      io.to(room).emit('ticket:message', { ticketId: ticket.id });
    }
  }

  sendSuccess(res, message, 201);
});

module.exports = { create, list, detail, update, remove, rate, reply, attachment, prepareUpload, readAttachment };

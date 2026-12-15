const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ROLES, TICKET_STATUS, TICKET_PRIORITY } = require('../constants');

const { AGENT, ADMIN } = ROLES;
const { OPEN, IN_PROGRESS } = TICKET_STATUS;

const priorityOrder = {
  [TICKET_PRIORITY.URGENT]: 0,
  [TICKET_PRIORITY.HIGH]: 1,
  [TICKET_PRIORITY.MEDIUM]: 2,
  [TICKET_PRIORITY.LOW]: 3,
};

// GET /api/queue
const getQueue = asyncHandler(async (req, res) => {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 10, 1), 50);
  const filter = req.query.filter || 'unclaimed';

  if (!['unclaimed', 'mine', 'overdue'].includes(filter)) {
    throw new ApiError(400, 'Invalid queue filter.');
  }

  const query = {};

  if (filter === 'unclaimed') {
    query.status = OPEN;
    query.assignedAgent = null;
  }

  if (filter === 'mine') {
    query.status = IN_PROGRESS;
    query.assignedAgent = req.user.id;
  }

  if (filter === 'overdue') {
    query.status = { $in: [OPEN, IN_PROGRESS] };
    query.slaDueAt = { $lt: new Date() };
    query.$or = [
      { assignedAgent: null },
      { assignedAgent: req.user.id },
    ];
  }

  const tickets = await Ticket.find(query).lean();

  tickets.sort((a, b) => {
    const priorityA = a.aiTriage?.priority || a.priority;
    const priorityB = b.aiTriage?.priority || b.priority;

    const priorityDifference =
      (priorityOrder[priorityA] ?? 99) -
      (priorityOrder[priorityB] ?? 99);

    if (priorityDifference !== 0) return priorityDifference;

    const slaA = a.slaDueAt
      ? new Date(a.slaDueAt).getTime()
      : Number.MAX_SAFE_INTEGER;

    const slaB = b.slaDueAt
      ? new Date(b.slaDueAt).getTime()
      : Number.MAX_SAFE_INTEGER;

    if (slaA !== slaB) return slaA - slaB;

    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  const total = tickets.length;
  const start = (page - 1) * limit;
  const results = tickets.slice(start, start + limit);

  sendSuccess(res, results, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    filter,
  });
});

// POST /api/queue/:id/claim
const claimTicket = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findOneAndUpdate(
    {
      _id: req.params.id,
      status: OPEN,
      assignedAgent: null,
    },
    {
      $set: {
        assignedAgent: req.user.id,
        status: IN_PROGRESS,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!ticket) {
    const existing = await Ticket.findById(req.params.id);

    if (!existing) {
      throw new ApiError(404, 'Ticket not found.');
    }

    throw new ApiError(409, 'This ticket is no longer available to claim.');
  }

  sendSuccess(res, ticket);
});

module.exports = {
  getQueue,
  claimTicket,
};

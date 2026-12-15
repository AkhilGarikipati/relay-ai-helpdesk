const Ticket = require('../models/Ticket');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { TICKET_STATUS } = require('../constants');

// GET /api/analytics
const getAnalytics = asyncHandler(async (req, res) => {
  // Count tickets from the database.
  const [
    total,
    open,
    inProgress,
    resolved,
    closed,
    resolvedByAI,
    escalated
  ] = await Promise.all([
    Ticket.countDocuments(),
    Ticket.countDocuments({ status: TICKET_STATUS.OPEN }),
    Ticket.countDocuments({ status: TICKET_STATUS.IN_PROGRESS }),
    Ticket.countDocuments({ status: TICKET_STATUS.RESOLVED }),
    Ticket.countDocuments({ status: TICKET_STATUS.CLOSED }),
    Ticket.countDocuments({ resolvedByAI: true }),
    Ticket.countDocuments({ escalatedAt: { $exists: true, $ne: null } })
  ]);

  // Calculate AI-resolved tickets as a percentage of all tickets.
  const aiResolutionRate = total > 0
    ? Math.round((resolvedByAI / total) * 100)
    : 0;

  return sendSuccess(res, {
    total,
    open,
    inProgress,
    resolved,
    closed,
    resolvedByAI,
    escalated,
    aiResolutionRate
  });
});

module.exports = { getAnalytics };
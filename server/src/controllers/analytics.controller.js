const Ticket = require('../models/Ticket');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { TICKET_STATUS } = require('../constants');

// GET /api/analytics
const getAnalytics = asyncHandler(async (req, res) => {
  const [
    total,
    open,
    inProgress,
    resolved,
    closed,
    resolvedByAI,
    escalated,
    slaBreaches
  ] = await Promise.all([
    Ticket.countDocuments(),
    Ticket.countDocuments({ status: TICKET_STATUS.OPEN }),
    Ticket.countDocuments({ status: TICKET_STATUS.IN_PROGRESS }),
    Ticket.countDocuments({ status: TICKET_STATUS.RESOLVED }),
    Ticket.countDocuments({ status: TICKET_STATUS.CLOSED }),
    Ticket.countDocuments({ resolvedByAI: true }),
    Ticket.countDocuments({
      escalatedAt: { $exists: true, $ne: null }
    }),

    // Count unresolved tickets past their SLA deadline.
    Ticket.countDocuments({
      status: {
        $in: [
          TICKET_STATUS.OPEN,
          TICKET_STATUS.IN_PROGRESS
        ]
      },
      slaDueAt: { $lt: new Date() }
    })
  ]);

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
    aiResolutionRate,
    slaBreaches
  });
});

module.exports = { getAnalytics };
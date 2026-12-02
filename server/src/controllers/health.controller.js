const mongoose = require('mongoose');
const { sendSuccess } = require('../utils/response');

// GET /api/health: quick check that the API and database are up.
// The frontend footer calls this to show "API connected".
function getHealth(req, res) {
  sendSuccess(res, {
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
  });
}

module.exports = { getHealth };

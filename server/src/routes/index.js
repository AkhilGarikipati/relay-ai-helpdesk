// Mounts every feature router under /api.
// To avoid merge conflicts: only uncomment/edit YOUR OWN lines.
const express = require('express');

const healthRoutes = require('./health.routes');
const exampleRoutes = require('./example.routes'); // TEMPLATE: remove before submission

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/examples', exampleRoutes); // TEMPLATE: remove before submission

// --- Ziang (auth & admin) ---
// router.use('/auth', require('./auth.routes'));
// router.use('/users', require('./user.routes'));
// router.use('/analytics', require('./analytics.routes'));

// --- Mingzhi (tickets) ---
// router.use('/tickets', require('./ticket.routes'));

// --- Akhil (AI & knowledge base) ---
// router.use('/kb', require('./kb.routes'));
// router.use('/chat', require('./chat.routes'));

// --- Aman (agent & real-time) ---
// router.use('/queue', require('./queue.routes'));
// router.use('/canned-replies', require('./cannedReply.routes'));
// router.use('/sla-rules', require('./slaRule.routes'));

module.exports = router;

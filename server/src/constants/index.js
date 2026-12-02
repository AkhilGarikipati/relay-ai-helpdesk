// Shared enums. Import these instead of typing raw strings like 'admin' or 'open'.
// The client keeps a copy in client/src/constants.js. Keep both in sync.

const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  AGENT: 'agent',
  ADMIN: 'admin',
});

const TICKET_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
});

const TICKET_PRIORITY = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  URGENT: 'urgent',
});

const SENDER_TYPE = Object.freeze({
  CUSTOMER: 'customer',
  AGENT: 'agent',
  AI: 'ai',
  SYSTEM: 'system',
});

const KB_DOC_STATUS = Object.freeze({
  PROCESSING: 'processing',
  READY: 'ready',
  FAILED: 'failed',
});

// Fixed ids for the three demo users created by `npm run seed`.
// Mock auth uses them too, so references like ticket.customer point at real users.
const MOCK_USER_IDS = Object.freeze({
  customer: '650000000000000000000001',
  agent: '650000000000000000000002',
  admin: '650000000000000000000003',
});

module.exports = {
  ROLES,
  TICKET_STATUS,
  TICKET_PRIORITY,
  SENDER_TYPE,
  KB_DOC_STATUS,
  MOCK_USER_IDS,
};

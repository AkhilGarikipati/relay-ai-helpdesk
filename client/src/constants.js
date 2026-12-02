// Copy of server/src/constants/index.js values the client needs. Keep both in sync.

export const ROLES = {
  CUSTOMER: 'customer',
  AGENT: 'agent',
  ADMIN: 'admin',
};

export const TICKET_STATUS = {
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
};

// Where each role lands after signing in
export const HOME_BY_ROLE = {
  customer: '/tickets',
  agent: '/agent/queue',
  admin: '/admin/users',
};

// Navigation links per role (used by Layout for the top bar and the mobile drawer)
export const NAV_BY_ROLE = {
  customer: [
    { label: 'My tickets', to: '/tickets' },
    { label: 'Get help', to: '/tickets/new' },
  ],
  agent: [{ label: 'Ticket queue', to: '/agent/queue' }],
  admin: [
    { label: 'Users and analytics', to: '/admin/users' },
    { label: 'Knowledge base', to: '/admin/knowledge-base' },
    { label: 'Ticket queue', to: '/agent/queue' },
  ],
};

// TEMPORARY: demo users for mock auth. Ids match MOCK_USER_IDS on the server (npm run seed).
export const MOCK_USERS = {
  customer: { id: '650000000000000000000001', name: 'Casey Customer', role: 'customer' },
  agent: { id: '650000000000000000000002', name: 'Alex Agent', role: 'agent' },
  admin: { id: '650000000000000000000003', name: 'Avery Admin', role: 'admin' },
};

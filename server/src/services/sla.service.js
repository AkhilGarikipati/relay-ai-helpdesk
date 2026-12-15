const { TICKET_PRIORITY } = require('../constants');

const slaHours = {
  [TICKET_PRIORITY.URGENT]: 1,
  [TICKET_PRIORITY.HIGH]: 4,
  [TICKET_PRIORITY.MEDIUM]: 24,
  [TICKET_PRIORITY.LOW]: 72,
};

function computeSlaDueAt(priority, from = new Date()) {
  const hours = slaHours[priority];
  if (typeof priority !== 'string' || typeof hours !== 'number') {
    throw new RangeError('Unknown ticket priority.');
  }
  return new Date(from.getTime() + hours * 3_600_000);
}

module.exports = { computeSlaDueAt };

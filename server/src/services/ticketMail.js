const User = require('../models/User');

async function notifyTicket(ticket, event) {
  const { RESEND_API_KEY, TICKET_EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !TICKET_EMAIL_FROM) return;
  try {
    const customer = await User.findById(ticket.customer).select('email').lean();
    if (!customer?.email) return;
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: TICKET_EMAIL_FROM,
        to: [customer.email],
        subject: `Relay ticket ${event}`,
        text: `Ticket: ${ticket.subject}\nStatus: ${ticket.status.replaceAll('_', ' ')}\n\nSign in to Relay to view the ticket.`,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) console.warn('Ticket email failed:', response.status);
  } catch (error) {
    console.warn('Ticket email failed:', error.message);
  }
}

module.exports = notifyTicket;

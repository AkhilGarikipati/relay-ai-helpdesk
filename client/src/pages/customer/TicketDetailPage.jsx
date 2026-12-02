import PagePlaceholder from '../../components/PagePlaceholder';

export default function TicketDetailPage() {
  return (
    <PagePlaceholder
      title="Ticket details"
      description="One ticket: its status, the full conversation, and live chat with the assigned agent."
      owner="Mingzhi (page) and Aman (live chat component)"
      branch="feature/ticket-detail"
      todos={[
        'Load the ticket with GET /api/tickets/:id and its messages',
        'Status history: opened, escalated, claimed, resolved',
        'Live chat component from Aman (Socket.io)',
        'Attachments preview',
        'After resolution: rate support (1 to 5) with an optional comment',
      ]}
    />
  );
}

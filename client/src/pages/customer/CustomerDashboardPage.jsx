import PagePlaceholder from '../../components/PagePlaceholder';

export default function CustomerDashboardPage() {
  return (
    <PagePlaceholder
      title="My tickets"
      description="Every ticket this customer has opened, with its status and the latest reply."
      owner="Mingzhi"
      branch="feature/customer-dashboard"
      todos={[
        'Load tickets with GET /api/tickets (customers only see their own)',
        'Show subject, status, priority and last update; table on desktop, cards on phones',
        'Filter by status (open, in progress, resolved, closed)',
        'Empty state: "You have no tickets yet" with a "Get help" button',
        'Click a ticket to open /tickets/:id',
      ]}
    />
  );
}

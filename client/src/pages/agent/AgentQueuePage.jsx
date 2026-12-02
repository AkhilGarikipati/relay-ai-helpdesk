import PagePlaceholder from '../../components/PagePlaceholder';

export default function AgentQueuePage() {
  return (
    <PagePlaceholder
      title="Ticket queue"
      description="Unclaimed and in-progress tickets, most urgent first, so agents know what to pick up next."
      owner="Aman"
      branch="feature/agent-queue"
      todos={[
        'Load the queue with GET /api/queue, sorted by priority and SLA due time',
        'Show the AI triage badge (category, priority, sentiment) in the amber "ai" colour',
        'Claim button: on 409, show "Another agent already claimed this ticket" and refresh',
        'Filters: unclaimed, mine, overdue',
        'Time left before SLA breach on each ticket',
      ]}
    />
  );
}

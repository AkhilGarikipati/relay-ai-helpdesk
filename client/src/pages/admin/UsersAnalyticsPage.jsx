import PagePlaceholder from '../../components/PagePlaceholder';

export default function UsersAnalyticsPage() {
  return (
    <PagePlaceholder
      title="Users and analytics"
      description="Manage who can use Relay and see how support is performing."
      owner="Ziang"
      branch="feature/admin-dashboard"
      todos={[
        'Users table: search, change role, deactivate',
        'Add a support agent',
        'Charts: tickets by status, average resolution time',
        'Share of tickets the AI resolved without a person',
        'SLA breaches this week',
      ]}
    />
  );
}

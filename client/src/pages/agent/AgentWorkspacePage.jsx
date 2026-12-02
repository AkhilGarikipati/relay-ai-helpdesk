import PagePlaceholder from '../../components/PagePlaceholder';

export default function AgentWorkspacePage() {
  return (
    <PagePlaceholder
      title="Agent workspace"
      description="Everything an agent needs to answer one ticket: the conversation so far, an AI-drafted reply to edit, and saved replies."
      owner="Aman"
      branch="feature/agent-workspace"
      todos={[
        'Conversation history, including what the AI already told the customer',
        'AI-drafted reply from Akhil\'s draft endpoint, clearly marked as AI and fully editable',
        'Insert a canned reply',
        'Send reply and resolve ticket',
        'Internal notes only agents can see',
        'New customer messages appear live (Socket.io)',
      ]}
    />
  );
}

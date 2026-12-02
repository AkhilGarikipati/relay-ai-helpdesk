import PagePlaceholder from '../../components/PagePlaceholder';

export default function NewTicketPage() {
  return (
    <PagePlaceholder
      title="Get help"
      description="The customer describes the problem, the AI assistant answers from the knowledge base, and they can ask for a person at any point."
      owner="Akhil"
      branch="feature/rag-chat"
      todos={[
        'Chat box that streams the AI answer from POST /api/chat',
        'Show cited knowledge-base articles under each AI answer (use the amber "ai" colour)',
        '"This solved it" marks the ticket resolved by AI',
        '"Talk to a person" creates the ticket with POST /api/tickets (Mingzhi) and escalates it',
        'Screenshot upload with type and size checks before sending',
        'If the AI service fails, say so and offer "Talk to a person" instead',
      ]}
    />
  );
}

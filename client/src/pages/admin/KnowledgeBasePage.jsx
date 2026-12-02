import PagePlaceholder from '../../components/PagePlaceholder';

export default function KnowledgeBasePage() {
  return (
    <PagePlaceholder
      title="Knowledge base"
      description="The documents the AI answers from. Upload help articles here and test what the assistant says."
      owner="Akhil"
      branch="feature/kb-ingestion"
      todos={[
        'Upload PDF or Markdown files (reject other types and anything over the size limit)',
        'List documents with their status: processing, ready, or failed with the reason',
        'Delete a document, which also removes its chunks',
        'Test box: ask a question and see the answer with its sources',
      ]}
    />
  );
}

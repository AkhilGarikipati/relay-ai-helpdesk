// Amber chip for anything the AI decided or wrote. Never use it for values a person set.
//
//   <AiChip kind="category" value={ticket.aiTriage.category} />    "Billing"
//   <AiChip kind="priority" value={ticket.aiTriage.priority} />    "High priority"
//   <AiChip kind="sentiment" value={ticket.aiTriage.sentiment} />  "Negative sentiment"
//   <AiChip kind="drafted" />                                      "AI-drafted" badge
//   <AiChip kind="source" label="Reset your password" href="..." clickable component="a" />
//
// label overrides the generated text. Other props go to MUI Chip (onClick, href, component...).
import { Chip } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { TICKET_PRIORITY_LABELS } from '../../constants';

const sentenceCase = (text = '') => text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, ' ');

const KINDS = {
  category: { text: (v) => sentenceCase(v), screenReader: 'Suggested by AI' },
  priority: {
    text: (v) => `${TICKET_PRIORITY_LABELS[v] ?? sentenceCase(v)} priority`,
    screenReader: 'Suggested by AI',
  },
  sentiment: { text: (v) => `${sentenceCase(v)} sentiment`, screenReader: 'Suggested by AI' },
  drafted: { text: () => 'AI-drafted' },
  source: { text: (v) => v, screenReader: 'Cited by AI' },
};

export default function AiChip({ kind = 'category', value, label, ...chipProps }) {
  const config = KINDS[kind] ?? KINDS.category;
  const text = label ?? config.text(value ?? '');

  return (
    <Chip
      color="ai"
      variant="outlined"
      icon={<AutoAwesomeIcon titleAccess={config.screenReader} />}
      label={text}
      title={text}
      {...chipProps}
    />
  );
}

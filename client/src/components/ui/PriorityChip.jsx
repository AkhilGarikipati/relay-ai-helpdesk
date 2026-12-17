// Ticket priority with a fixed label, colour and arrow icon (so it does not rely on colour alone).
//
//   <PriorityChip priority={ticket.priority} />   // low | medium | high | urgent
//
// This is the priority a person set. For the AI's suggested priority, use
// <AiChip kind="priority" value={ticket.aiTriage.priority} /> instead.
import { Chip } from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import DragHandleIcon from '@mui/icons-material/DragHandle';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardDoubleArrowUpIcon from '@mui/icons-material/KeyboardDoubleArrowUp';
import { TICKET_PRIORITY_LABELS } from '../../constants';

const ICONS = {
  low: KeyboardArrowDownIcon,
  medium: DragHandleIcon,
  high: KeyboardArrowUpIcon,
  urgent: KeyboardDoubleArrowUpIcon,
};

export default function PriorityChip({ priority, sx, ...chipProps }) {
  const known = Object.prototype.hasOwnProperty.call(TICKET_PRIORITY_LABELS, priority);
  const colours = known ? priority : 'low';
  const Icon = ICONS[colours];

  return (
    <Chip
      icon={<Icon />}
      label={known ? TICKET_PRIORITY_LABELS[priority] : priority || 'Unknown'}
      sx={[
        {
          bgcolor: `priority.${colours}.bg`,
          color: `priority.${colours}.fg`,
          fontWeight: 700,
          '& .MuiChip-icon': { color: 'inherit' },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...chipProps}
    />
  );
}

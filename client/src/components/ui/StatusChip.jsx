// Ticket status with a fixed label and colour, the same on every page.
//
//   <StatusChip status={ticket.status} />   // open | in_progress | resolved | closed
//
// Colours live in theme.js (palette.status). Labels live in constants.js (TICKET_STATUS_LABELS).
import { Chip } from '@mui/material';
import { TICKET_STATUS_LABELS } from '../../constants';

export default function StatusChip({ status, sx, ...chipProps }) {
  const known = Object.prototype.hasOwnProperty.call(TICKET_STATUS_LABELS, status);
  const colours = known ? status : 'closed'; // unknown values fall back to neutral grey

  return (
    <Chip
      label={known ? TICKET_STATUS_LABELS[status] : status || 'Unknown'}
      sx={[
        { bgcolor: `status.${colours}.bg`, color: `status.${colours}.fg`, fontWeight: 700 },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...chipProps}
    />
  );
}

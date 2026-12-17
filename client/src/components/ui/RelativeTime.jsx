// "2 hours ago" that keeps itself up to date. Hover shows the exact date and time.
//
//   Updated <RelativeTime value={ticket.updatedAt} />
//   SLA due <RelativeTime value={ticket.slaDueAt} />     // future dates read "in 3 hours"
//
// For plain strings (exports, tooltips), use formatDate / formatRelative from utils/format.js.
import { useEffect, useState } from 'react';
import { Typography } from '@mui/material';
import { formatDate, formatRelative, toDate } from '../../utils/format';

const MINUTE = 60 * 1000;

export default function RelativeTime({ value, sx, ...typographyProps }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const date = toDate(value);
  if (!date) return <span>—</span>;

  return (
    <Typography
      component="time"
      variant="inherit"
      dateTime={date.toISOString()}
      title={formatDate(date, { time: true })}
      {...typographyProps}
      sx={[{ whiteSpace: 'nowrap' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {formatRelative(date, now)}
    </Typography>
  );
}

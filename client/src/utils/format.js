// Date helpers. Use these so every page shows dates the same way.
//
//   formatDate(ticket.createdAt)                  -> "Mar 12, 2026"
//   formatDate(ticket.createdAt, { time: true })  -> "Mar 12, 2026, 2:05 PM"
//   formatRelative(ticket.updatedAt)              -> "2 hours ago", "yesterday", "in 3 hours"
//
// For a live "2 hours ago" label in the UI, use <RelativeTime value={...} /> from components/ui.
// Missing or invalid dates return an em dash so tables never show "Invalid Date".

const LOCALE = 'en-US'; // fixed, so every teammate and screenshot shows the same format
const EMPTY = '—';

const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const relativeFormat = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

const UNITS = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
];

export function toDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value, { time = false } = {}) {
  const date = toDate(value);
  if (!date) return EMPTY;
  return (time ? dateTimeFormat : dateFormat).format(date);
}

export function formatRelative(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return EMPTY;

  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) < 45) return seconds <= 0 ? 'just now' : 'in a moment';

  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit);
  }
  return relativeFormat.format(seconds < 0 ? -1 : 1, 'minute');
}

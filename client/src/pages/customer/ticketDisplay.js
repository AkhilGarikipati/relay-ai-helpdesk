export const statusLabels = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

export function dateLabel(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

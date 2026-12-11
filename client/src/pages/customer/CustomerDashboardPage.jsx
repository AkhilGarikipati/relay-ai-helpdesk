import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import TicketFields from './TicketFields';
import { TICKET_STATUS_LABELS } from '../../constants';
import { DataTable, PageContainer, PageHeader, PriorityChip, StatusChip } from '../../components/ui';
import { formatDate } from '../../utils/format';
import useAsync from '../../hooks/useAsync';

const blank = { subject: '', description: '' };

export default function CustomerDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState('');

  const { data, meta, loading, error, reload } = useAsync(
    () => api.get('/tickets', { params: { status: status || undefined, page, limit: 10 } }),
    [user.id, status, page],
  );

  async function create(event) {
    event.preventDefault();
    if (!draft.subject.trim() || !draft.description.trim()) {
      setCreateError('Enter a subject and description.');
      return;
    }
    setSaving(true);
    setCreateError('');
    try {
      const { data } = await api.post('/tickets', draft);
      navigate(`/tickets/${data._id}`);
    } catch (failure) {
      setCreateError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader title="My tickets" actions={<>
        <Button component={Link} to="/tickets/new" variant="outlined">Get help</Button>
        <Button variant="contained" onClick={() => { setDraft(blank); setCreateError(''); setCreating(true); }}>Create ticket</Button>
      </>} />
      <Stack spacing={2}>
      <TextField select label="Status" value={status} size="small" sx={{ alignSelf: { sm: 'flex-start' }, minWidth: '16ch' }}
        onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
        <MenuItem value="">All statuses</MenuItem>
        {Object.entries(TICKET_STATUS_LABELS).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
      <DataTable label="My tickets" rows={data ?? []} loading={loading} error={error} onRetry={reload}
        columns={[
          { field: 'subject', label: 'Subject', render: (t) => <Button component={Link} to={`/tickets/${t._id}`}>{t.subject}</Button> },
          { field: 'status', label: 'Status', render: (t) => <StatusChip status={t.status} /> },
          { field: 'priority', label: 'Priority', render: (t) => <PriorityChip priority={t.priority} /> },
          { field: 'updatedAt', label: 'Last update', render: (t) => formatDate(t.updatedAt, { time: true }) },
          { field: 'latestReply', label: 'Latest reply' },
        ]}
        emptyState={status
          ? { title: 'No tickets match this status', action: { label: 'Clear filter', onClick: () => { setStatus(''); setPage(1); } } }
          : { title: 'You have no tickets yet', action: { label: 'Get help', to: '/tickets/new' } }}
      />
      {(page > 1 || meta?.totalPages > 1) && <Stack direction="row" spacing={1} alignItems="center">
        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <Typography variant="body2">Page {page} of {Math.max(meta?.totalPages || 1, 1)}</Typography>
        <Button disabled={page >= (meta?.totalPages || 1)} onClick={() => setPage(page + 1)}>Next</Button>
      </Stack>}
      </Stack>
      <Dialog open={creating} onClose={() => { if (!saving) setCreating(false); }} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={create}>
          <DialogTitle>Create ticket</DialogTitle>
          <DialogContent>
            {createError && <Alert severity="error">{createError}</Alert>}
            <TicketFields values={draft} onChange={setDraft} />
          </DialogContent>
          <DialogActions>
            <Button disabled={saving} onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Creating…' : 'Create ticket'}</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </PageContainer>
  );
}

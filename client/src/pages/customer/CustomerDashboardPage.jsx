import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import TicketFields from './TicketFields';
import { dateLabel, statusLabels } from './ticketDisplay';

const blank = { subject: '', description: '' };

export default function CustomerDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setResult(null);
    api.get('/tickets', { params: { status: status || undefined, page, limit: 10 } })
      .then((response) => { if (active) setResult(response); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [user.id, status, page, refresh]);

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

  const tickets = result?.data || [];
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2}>
        <Typography component="h1" variant="h4">My tickets</Typography>
        <Stack direction="row" spacing={1}>
          <Button component={Link} to="/tickets/new" variant="outlined">Get help</Button>
          <Button variant="contained" onClick={() => { setDraft(blank); setCreateError(''); setCreating(true); }}>Create ticket</Button>
        </Stack>
      </Stack>
      <TextField select label="Status" value={status} size="small" sx={{ maxWidth: 240 }}
        onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
        <MenuItem value="">All statuses</MenuItem>
        {Object.entries(statusLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
      {error && <Alert severity="error" action={<Button onClick={() => setRefresh(refresh + 1)}>Retry</Button>}>{error}</Alert>}
      {!result && !error && <Box role="status" aria-label="Loading tickets"><CircularProgress size={24} /></Box>}
      {result && !tickets.length && <Alert severity="info">{status ? 'No tickets match this status.' : 'You have no tickets yet.'}</Alert>}
      {!!tickets.length && <>
        <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: 'none', md: 'block' } }}>
          <Table aria-label="My tickets">
            <TableHead><TableRow>
              {['Subject', 'Status', 'Priority', 'Last update', 'Latest reply'].map((label) => <TableCell key={label}>{label}</TableCell>)}
            </TableRow></TableHead>
            <TableBody>{tickets.map((ticket) => (
              <TableRow key={ticket._id}>
                <TableCell><Button component={Link} to={`/tickets/${ticket._id}`}>{ticket.subject}</Button></TableCell>
                <TableCell><Chip size="small" label={statusLabels[ticket.status]} /></TableCell>
                <TableCell sx={{ textTransform: 'capitalize' }}>{ticket.priority}</TableCell>
                <TableCell>{dateLabel(ticket.updatedAt)}</TableCell>
                <TableCell sx={{ overflowWrap: 'anywhere' }}>{ticket.latestReply || '—'}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </TableContainer>
        <Stack spacing={1} sx={{ display: { xs: 'flex', md: 'none' } }}>
          {tickets.map((ticket) => <Card key={ticket._id} variant="outlined">
            <CardContent>
              <Button component={Link} to={`/tickets/${ticket._id}`}>{ticket.subject}</Button>
              <Stack direction="row" gap={1} flexWrap="wrap">
                <Chip size="small" label={statusLabels[ticket.status]} />
                <Chip size="small" variant="outlined" label={ticket.priority} />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{dateLabel(ticket.updatedAt)}</Typography>
              {ticket.latestReply && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{ticket.latestReply}</Typography>}
            </CardContent>
          </Card>)}
        </Stack>
      </>}
      {(page > 1 || result?.meta?.totalPages > 1) && <Stack direction="row" spacing={1} alignItems="center">
        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <Typography variant="body2">Page {page} of {Math.max(result?.meta?.totalPages || 1, 1)}</Typography>
        <Button disabled={page >= (result?.meta?.totalPages || 1)} onClick={() => setPage(page + 1)}>Next</Button>
      </Stack>}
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
    </Stack>
  );
}

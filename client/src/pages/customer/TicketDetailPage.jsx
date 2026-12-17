import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Paper, Rating, Stack, TextField, Typography,
} from '@mui/material';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { HOME_BY_ROLE } from '../../constants';
import TicketFields from './TicketFields';
import { AiMessageBlock, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader, PriorityChip, StatusChip } from '../../components/ui';
import { formatDate } from '../../utils/format';

const dateLabel = (value) => formatDate(value, { time: true });

const activeStatuses = ['open', 'in_progress'];
const staffActions = {
  open: [['in_progress', 'Start work'], ['closed', 'Close ticket']],
  in_progress: [['resolved', 'Resolve ticket']],
  resolved: [['in_progress', 'Reopen ticket'], ['closed', 'Close ticket']],
  closed: [],
};

function AttachmentPreview({ attachment, id }) {
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl;
    const match = attachment.url.match(/^\/api\/tickets\/[a-f0-9]{24}\/attachments\/([a-f0-9]{24})$/i);
    if (!match) {
      setError('This attachment uses a different storage provider.');
      return;
    }
    api.get(`/tickets/${id}/attachments/${match[1]}`, { responseType: 'blob' })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPreview(objectUrl);
      })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.url, id]);

  return (
    <Paper variant="outlined" sx={{ p: 2, minWidth: 0, maxWidth: '100%' }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{attachment.fileName || 'Attachment'}</Typography>
      {error && <Typography color="text.secondary" variant="body2">{error}</Typography>}
      {!preview && !error && <LoadingState label="Loading attachment" />}
      {preview && <Box component="img" alt={attachment.fileName || 'Ticket attachment'} src={preview}
        sx={{ width: '100%', maxHeight: '40vh', objectFit: 'contain', mt: 1 }} />}
    </Paper>
  );
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const validId = /^[a-f0-9]{24}$/i.test(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [result, setResult] = useState(null);
  const [readError, setReadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');

  useEffect(() => {
    let active = true;
    setReadError('');
    if (!validId) return;
    api.get(`/tickets/${id}`)
      .then(({ data }) => { if (active) setResult({ ...data, viewer: user.id, role: user.role }); })
      .catch((failure) => { if (active) setReadError(failure.message); });
    return () => { active = false; };
  }, [id, validId, user.id, user.role, refresh]);

  async function run(action) {
    if (busy) return false;
    setBusy(true);
    setActionError('');
    try {
      await action();
      setRefresh((value) => value + 1);
      return true;
    } catch (failure) {
      setActionError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const back = <Button component={Link} to={HOME_BY_ROLE[user.role]}>Back</Button>;
  if (!validId || readError) {
    return <PageContainer><PageHeader title="Ticket details" actions={back} />
      {readError && validId
        ? <ErrorState error={readError} onRetry={() => setRefresh((value) => value + 1)} />
        : <ErrorState error="This ticket link is invalid. Go back and choose a ticket from your list." />}
    </PageContainer>;
  }
  if (result?.ticket?._id !== id.toLowerCase() || result.viewer !== user.id || result.role !== user.role) {
    return <PageContainer><LoadingState label="Loading ticket" /></PageContainer>;
  }

  const { ticket, messages } = result;
  const isCustomer = user.role === 'customer';
  const editable = ticket.status === 'open' && !ticket.assignedAgent;
  const deletable = user.role === 'admin' || (isCustomer && editable);
  const rateable = isCustomer && !ticket.rating?.score &&
    (ticket.status === 'resolved' || (ticket.status === 'closed' && ticket.resolvedAt));
  const changes = isCustomer
    ? (['open', 'resolved'].includes(ticket.status) ? [['closed', 'Close ticket']] : [])
    : staffActions[ticket.status];
  const events = messages.filter(({ senderType }) => senderType === 'system');
  const conversation = messages.filter(({ senderType }) => senderType !== 'system');

  async function upload(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) {
      setActionError('Choose a PNG, JPEG, GIF or WebP image up to 5 MB.');
      return;
    }
    const body = new FormData();
    body.append('file', file);
    await run(() => api.post(`/tickets/${id}/attachments`, body));
  }

  return (
    <PageContainer maxWidth="md">
      <PageHeader title={ticket.subject} actions={back} />
      <Stack spacing={3}>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <StatusChip status={ticket.status} />
        <PriorityChip priority={ticket.priority} />
      </Stack>
      <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{ticket.description}</Typography>
      {actionError && <Alert severity="error">{actionError}</Alert>}
      <Stack direction="row" gap={1} flexWrap="wrap">
        {editable && <Button disabled={busy} variant="outlined" onClick={() => setEdit({ subject: ticket.subject, description: ticket.description })}>Edit details</Button>}
        {changes.map(([status, label]) => <Button key={status} disabled={busy} variant="outlined"
          onClick={() => run(() => api.patch(`/tickets/${id}`, { status }))}>{label}</Button>)}
        {deletable && <Button disabled={busy} color="error" onClick={() => setConfirmDelete(true)}>Delete ticket</Button>}
      </Stack>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography component="h2" variant="h6">Status history</Typography>
        <Typography variant="body2">Opened · {dateLabel(ticket.createdAt)}</Typography>
        {ticket.escalatedAt && <Typography variant="body2">Escalated · {dateLabel(ticket.escalatedAt)}</Typography>}
        {ticket.assignedAgent && <Typography variant="body2">Claimed by an agent</Typography>}
        {events.map((message) => <Typography key={message._id} variant="body2">{message.body} · {dateLabel(message.createdAt)}</Typography>)}
        {ticket.resolvedAt && !events.some(({ body }) => body === 'Status changed to resolved.') &&
          <Typography variant="body2">Resolved · {dateLabel(ticket.resolvedAt)}</Typography>}
      </Paper>
      <Stack spacing={2}>
        <Typography component="h2" variant="h6">Conversation</Typography>
        {!conversation.length && <EmptyState title="No replies yet" />}
        {conversation.map((message) => message.senderType === 'ai' ? (
          <AiMessageBlock key={message._id} label={`AI reply · ${dateLabel(message.createdAt)}`} sources={message.citations}>{message.body}</AiMessageBlock>
        ) : <Paper variant="outlined" key={message._id} sx={{ p: 2 }}>
          <Stack direction="row" gap={1} alignItems="center">
            <Chip label={message.senderType} size="small" />
            <Typography variant="caption">{dateLabel(message.createdAt)}</Typography>
            {message.isInternal && <Chip label="Internal" variant="outlined" size="small" />}
          </Stack>
          <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.body}</Typography>
        </Paper>)}
      </Stack>
      <Stack spacing={2}>
        <Typography component="h2" variant="h6">Attachments</Typography>
        {!ticket.attachments?.length && <EmptyState title="No attachments yet" />}
        <Stack direction="row" gap={2} flexWrap="wrap">
          {ticket.attachments?.map((attachment) => <AttachmentPreview key={attachment.url} attachment={attachment} id={id} />)}
        </Stack>
        {activeStatuses.includes(ticket.status) && <Box>
          <Button component="label" variant="outlined" disabled={busy}>
            Upload image
            <input type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" onChange={upload} />
          </Button>
        </Box>}
      </Stack>
      {ticket.rating?.score && <Stack spacing={1}>
        <Typography component="h2" variant="h6">Support rating</Typography>
        <Rating value={ticket.rating.score} readOnly />
        {ticket.rating.comment && <Typography>{ticket.rating.comment}</Typography>}
      </Stack>}
      {rateable && <Stack component="form" spacing={2} alignItems="start"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await run(() => api.post(`/tickets/${id}/rating`, { score, comment }))) {
            setScore(0);
            setComment('');
          }
        }}>
        <Typography component="h2" variant="h6">Rate support</Typography>
        <Rating name="support-rating" value={score} onChange={(_, value) => setScore(value || 0)} />
        <TextField label="Comment (optional)" multiline minRows={2} fullWidth value={comment}
          inputProps={{ maxLength: 1000 }} onChange={(event) => setComment(event.target.value)} />
        <Button type="submit" variant="contained" disabled={busy || !score}>Submit rating</Button>
      </Stack>}
      <Dialog open={Boolean(edit)} onClose={() => { if (!busy) setEdit(null); }} fullWidth maxWidth="sm">
        {edit && <Box component="form" onSubmit={async (event) => {
          event.preventDefault();
          if (await run(() => api.patch(`/tickets/${id}`, edit))) setEdit(null);
        }}>
          <DialogTitle>Edit ticket details</DialogTitle>
          <DialogContent>
            {actionError && <Alert severity="error">{actionError}</Alert>}
            <TicketFields values={edit} onChange={setEdit} />
          </DialogContent>
          <DialogActions>
            <Button disabled={busy} onClick={() => setEdit(null)}>Cancel</Button>
            <Button disabled={busy} type="submit">Save changes</Button>
          </DialogActions>
        </Box>}
      </Dialog>
      <ConfirmDialog open={confirmDelete} title="Delete this ticket?" danger
        message="The ticket and its attachments will be removed." confirmLabel="Delete ticket"
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await api.delete(`/tickets/${id}`);
          navigate(HOME_BY_ROLE[user.role], { replace: true });
        }}
      />
      </Stack>
    </PageContainer>
  );
}

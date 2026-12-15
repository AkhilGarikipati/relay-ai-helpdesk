
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import api, { getToken } from '../../api/client';
import { io } from 'socket.io-client';
import useAsync from '../../hooks/useAsync';
import { useToast } from '../../components/ui/Toast';

import PageContainer from '../../components/ui/PageContainer';
import PageHeader from '../../components/ui/PageHeader';
import StatusChip from '../../components/ui/StatusChip';
import PriorityChip from '../../components/ui/PriorityChip';
import AiChip from '../../components/ui/AiChip';

export default function AgentWorkspacePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [draft, setDraft] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [isInternal, setIsInternal] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [cannedReply, setCannedReply] = useState('');

  const cannedReplies = [
    { title: 'Greeting and acknowledgment', body: 'Hi, thanks for reaching out. I understand your concern and will be happy to help.' },
    { title: 'Request more information', body: 'Could you please provide a few more details so I can investigate this issue further?' },
    { title: 'Troubleshooting steps', body: 'Please try signing out and signing back in. If the issue continues, let me know and I will investigate further.' },
    { title: 'Issue resolved', body: 'The issue has been resolved. Please try again and let me know if you experience any further problems.' },
    { title: 'Follow-up', body: 'I am following up to check whether the issue has been resolved. Please let me know if you need any further assistance.' },
  ];

  const {
    data,
    loading,
    error,
    reload,
  } = useAsync(() => api.get(`/tickets/${id}`), [id]);

  const ticket = data?.ticket;
  const messages = data?.messages || [];

  // Receive live ticket updates without changing the REST message workflow.
  useEffect(() => {
    const token = getToken();
    if (!token || !id) return undefined;

    const socket = io({
      auth: { token },
    });

    socket.on('connect', () => {
      socket.emit('ticket:join', id);
    });

    const refreshMessages = () => {
      reload();
    };

    socket.on('ticket:message', refreshMessages);
    socket.on('ticket:internal-note', refreshMessages);

    return () => {
      socket.disconnect();
    };
  }, [id, reload]);


  const generateDraft = async () => {
    setDrafting(true);

    try {
      const response = await api.post(`/chat/tickets/${id}/draft`);
      const generated = response?.body || response?.data?.body;

      if (generated) {
        setDraft(generated);
      } else {
        await reload();
        toast.success('AI draft generated. Check conversation history.');
      }
    } catch (err) {
      toast.error(err.message || 'Could not generate AI draft.');
    } finally {
      setDrafting(false);
    }
  };

  const sendReply = async () => {
    if (!draft.trim()) return;

    setSending(true);
    try {
      await api.post(`/tickets/${id}/replies`, {
        body: draft.trim(),
        isInternal,
      });
      setDraft('');
      await reload();
      toast.success(isInternal ? 'Internal note saved.' : 'Reply sent.');
    } catch (err) {
      toast.error(err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const resolveTicket = async () => {
    if (!window.confirm('Are you sure you want to resolve this ticket?')) {
      return;
    }

    setResolving(true);

    try {
      await api.patch(`/tickets/${id}`, { status: 'resolved' });
      toast.success('Ticket resolved successfully.');
      navigate('/agent/queue');
    } catch (err) {
      toast.error(err.message || 'Could not resolve ticket.');
    } finally {
      setResolving(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </PageContainer>
    );
  }

  if (error || !ticket) {
    return (
      <PageContainer>
        <Alert severity="error">
          {error?.message || 'Ticket could not be found.'}
        </Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate('/agent/queue')}>
          Back to queue
        </Button>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={ticket.subject}
        description={`Ticket ID: ${ticket._id}`}
        actions={
          <Button variant="outlined" onClick={() => navigate('/agent/queue')}>
            Back to queue
          </Button>
        }
      />

      <Stack spacing={3}>
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Ticket details
            </Typography>

            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
              <StatusChip status={ticket.status} />
              <PriorityChip priority={ticket.priority} />
              {ticket.aiTriage?.category && (
                <AiChip kind="category" value={ticket.aiTriage.category} />
              )}
              {ticket.aiTriage?.sentiment && (
                <AiChip kind="sentiment" value={ticket.aiTriage.sentiment} />
              )}
            </Stack>

            <Typography color="text.secondary" variant="body2">
              Customer description
            </Typography>

            <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>
              {ticket.description}
            </Typography>

            {ticket.aiTriage?.summary && (
              <Alert severity="info" sx={{ mt: 2 }}>
                <Typography fontWeight={700}>AI summary</Typography>
                {ticket.aiTriage.summary}
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Conversation history
            </Typography>

            {messages.length === 0 ? (
              <Typography color="text.secondary">
                No messages yet.
              </Typography>
            ) : (
              <Stack spacing={2}>
                {messages.map((message) => (
                  <Box
                    key={message._id}
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      bgcolor: message.isInternal
                        ? 'action.hover'
                        : 'background.default',
                      border: 1,
                      borderColor: 'divider',
                    }}
                  >
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography fontWeight={700}>
                        {message.senderType === 'ai'
                          ? 'AI Assistant'
                          : message.senderType === 'system'
                            ? 'System'
                            : message.senderType === 'agent'
                              ? 'Agent'
                              : 'Customer'}
                      </Typography>

                      {message.isInternal && (
                        <AiChip kind="drafted" label="Internal" />
                      )}
                    </Stack>

                    <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>
                      {message.body}
                    </Typography>

                    <Typography variant="caption" color="text.secondary">
                      {message.createdAt
                        ? new Date(message.createdAt).toLocaleString()
                        : ''}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Reply workspace
            </Typography>

            <Button
              variant="outlined"
              color="ai"
              onClick={generateDraft}
              disabled={drafting || ticket.status === 'resolved' || ticket.status === 'closed'}
            >
              {drafting ? 'Generating...' : 'Generate AI draft'}
            </Button>

            <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
              <Button
                variant={!isInternal ? 'contained' : 'outlined'}
                onClick={() => { setDraft(''); setIsInternal(false); }}
              >
                Public reply
              </Button>
              <Button
                variant={isInternal ? 'contained' : 'outlined'}
                color="warning"
                onClick={() => { setDraft(''); setIsInternal(true); }}
              >
                Internal note
              </Button>
            </Stack>

            <TextField
              select
              fullWidth
              label="Canned replies"
              value={cannedReply}
              onChange={(event) => {
                const selected = cannedReplies.find((item) => item.title === event.target.value);
                setCannedReply(event.target.value);
                if (selected) setDraft(selected.body);
              }}
              sx={{ mt: 2 }}
              disabled={sending || ticket.status === 'resolved' || ticket.status === 'closed'}
            >
              <MenuItem value="">Choose a saved response</MenuItem>
              {cannedReplies.map((item) => (
                <MenuItem key={item.title} value={item.title}>
                  {item.title}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              fullWidth
              multiline
              minRows={5}
              label={isInternal ? 'Write an internal note' : 'Write a public reply'}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              sx={{ mt: 2 }}
              disabled={sending || ticket.status === 'resolved' || ticket.status === 'closed'}
            />

            <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
              <Button
                variant="contained"
                onClick={sendReply}
                disabled={
                  sending ||
                  !draft.trim() ||
                  ticket.status === 'resolved' ||
                  ticket.status === 'closed'
                }
              >
                {sending ? 'Sending...' : isInternal ? 'Save internal note' : 'Send reply'}
              </Button>
            </Stack>

            <Divider sx={{ my: 2 }} />

            <Button
              variant="contained"
              color="success"
              onClick={resolveTicket}
              disabled={
                resolving ||
                ticket.status !== 'in_progress'
              }
            >
              {resolving ? 'Resolving...' : 'Resolve ticket'}
            </Button>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}

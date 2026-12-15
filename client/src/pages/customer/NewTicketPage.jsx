// "Get help": the customer chats with the AI assistant, which answers from the knowledge base.
// The chat lives only in this page. A ticket is created when the customer finishes: "This solved
// it" (POST /api/chat/resolve) or "Talk to a person" (POST /api/chat/escalate). Owner: Akhil.
import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';

import api from '../../api/client';
import { sourceChips, streamChat } from '../../api/chatStream';
import {
  AiMessageBlock,
  ConfirmDialog,
  EmptyState,
  FormField,
  PageContainer,
  PageHeader,
  useToast,
} from '../../components/ui';

const MESSAGE_MAX_LENGTH = 2000; // per message, same as the server
const HISTORY_MAX_ITEMS = 10; // earlier turns sent with each question
const QUESTIONS_MAX = 10; // a ticket holds up to 20 messages: 10 questions and 10 answers
const STICK_TO_BOTTOM_PX = 120;

// Long AI answers are cut to fit the server's limit when the chat is saved as a ticket
function clip(text) {
  return text.length <= MESSAGE_MAX_LENGTH ? text : `${text.slice(0, MESSAGE_MAX_LENGTH - 1)}…`;
}

// The finished part of the chat, in the shape the server expects
function finishedTurns(turns) {
  return turns
    .filter((turn) => turn.role === 'user' || turn.status === 'done')
    .map((turn) =>
      turn.role === 'user'
        ? { role: 'user', content: turn.content }
        : {
            role: 'assistant',
            content: clip(turn.content),
            ...(turn.sources.length > 0 && { sources: turn.sources }),
          },
    );
}

function CustomerMessage({ children }) {
  return (
    <Paper
      variant="outlined"
      sx={{ alignSelf: 'flex-end', maxWidth: { xs: '90%', sm: '80%' }, px: 2, py: 1.5, bgcolor: 'action.hover' }}
    >
      <Typography variant="caption" component="p" color="text.secondary">
        You
      </Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{children}</Typography>
    </Paper>
  );
}

export default function NewTicketPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(null); // 'resolve' | 'escalate' while a ticket is being created
  const [resolved, setResolved] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const controllerRef = useRef(null);
  const savingRef = useRef(false); // blocks a second ticket before React re-renders the buttons
  const nextIdRef = useRef(0);
  const endRef = useRef(null);
  const stickRef = useRef(true);

  // Stop a running answer when the customer leaves the page
  useEffect(() => () => controllerRef.current?.abort(), []);

  // Follow the answer as it streams in, unless the customer has scrolled up to read
  useEffect(() => {
    const onScroll = () => {
      const { scrollHeight } = document.documentElement;
      stickRef.current = window.innerHeight + window.scrollY >= scrollHeight - STICK_TO_BOTTOM_PX;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (turns.length > 0 && stickRef.current) endRef.current?.scrollIntoView({ block: 'end' });
  }, [turns, error]);

  const questionCount = turns.filter((turn) => turn.role === 'user').length;
  const limitReached = questionCount >= QUESTIONS_MAX;
  const canResolve =
    !streaming && turns.some((turn) => turn.role === 'assistant' && turn.status === 'done' && !turn.noAnswer);
  const busy = Boolean(saving);

  const updateTurn = (id, change) =>
    setTurns((prev) => prev.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)));

  async function send() {
    const message = draft.trim();
    if (!message || streaming || busy || limitReached) return;

    const history = finishedTurns(turns)
      .slice(-HISTORY_MAX_ITEMS)
      .map(({ role, content }) => ({ role, content }));
    const userId = (nextIdRef.current += 1);
    const answerId = (nextIdRef.current += 1);
    const controller = new AbortController();
    controllerRef.current = controller;
    stickRef.current = true;
    setTurns((prev) => [
      ...prev,
      { id: userId, role: 'user', content: message },
      { id: answerId, role: 'assistant', content: '', sources: [], status: 'streaming' },
    ]);
    setDraft('');
    setError(null);
    setStreaming(true);

    try {
      const result = await streamChat({
        message,
        history,
        signal: controller.signal,
        onToken: (text) => updateTurn(answerId, (turn) => ({ content: turn.content + text })),
        onSources: (sources) => updateTurn(answerId, () => ({ sources })),
      });
      updateTurn(answerId, () => ({ status: 'done', noAnswer: result.noAnswer }));
    } catch (err) {
      // The question stays in the chat, so "Talk to a person" still sends it
      setTurns((prev) => prev.filter((turn) => turn.id !== answerId));
      if (err.name !== 'AbortError') setError(err);
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      setStreaming(false);
    }
  }

  async function resolveChat() {
    if (savingRef.current || !canResolve) return;
    savingRef.current = true;
    setSaving('resolve');
    try {
      const { data } = await api.post('/chat/resolve', { messages: finishedTurns(turns) });
      setResolved(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      savingRef.current = false;
      setSaving(null);
    }
  }

  // Called by the confirm dialog: it shows an error and stays open if this throws
  async function escalate() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving('escalate');
    controllerRef.current?.abort(); // a half-written answer is not sent
    try {
      const { data } = await api.post('/chat/escalate', { messages: finishedTurns(turns) });
      toast.success('Ticket created. Our support team will reply on this page.');
      navigate(`/tickets/${data.id}`);
    } finally {
      savingRef.current = false;
      setSaving(null);
    }
  }

  function startOver() {
    controllerRef.current?.abort();
    setTurns([]);
    setDraft('');
    setError(null);
    setResolved(null);
  }

  function handleKeyDown(event) {
    // Enter sends, Shift+Enter adds a new line
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  const talkButton = (props) => (
    <Button disabled={busy} onClick={() => setConfirmOpen(true)} {...props}>
      Talk to a person
    </Button>
  );

  return (
    <PageContainer maxWidth="md">
      <PageHeader
        title="Get help"
        description="Ask a question and our AI assistant answers from our help articles. You can talk to a person at any time."
      />

      <Stack spacing={2}>
        {turns.length === 0 ? (
          <Paper variant="outlined">
            <EmptyState
              icon={<ChatBubbleOutlineIcon />}
              title="Ask a question to get started"
              message="Describe your problem in your own words. If the answer doesn't help, you can talk to a person."
            />
          </Paper>
        ) : (
          <Stack spacing={2} role="log" aria-label="Conversation" aria-busy={streaming}>
            {turns.map((turn) =>
              turn.role === 'user' ? (
                <CustomerMessage key={turn.id}>{turn.content}</CustomerMessage>
              ) : (
                <AiMessageBlock
                  key={turn.id}
                  label="AI assistant"
                  loading={turn.status === 'streaming'}
                  sources={sourceChips(turn.sources)}
                >
                  {turn.content}
                </AiMessageBlock>
              ),
            )}
          </Stack>
        )}

        {error && (
          <Alert severity={error.status === 429 || error.code === 'rate_limited' ? 'info' : 'error'}>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {error.message}
            </Typography>
            <Box sx={{ mt: 1.5 }}>{talkButton({ variant: 'outlined', color: 'inherit', size: 'small' })}</Box>
          </Alert>
        )}

        {resolved ? (
          <Paper variant="outlined" role="status" sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <CheckCircleOutlineIcon color="success" aria-hidden />
              <Typography variant="h6" component="h2">
                Glad that helped
              </Typography>
            </Stack>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              We saved this chat in My tickets as resolved, so you can find the answer again.
            </Typography>
            <Stack direction="row" useFlexGap spacing={1} sx={{ mt: 2, flexWrap: 'wrap' }}>
              <Button variant="contained" component={RouterLink} to="/tickets">
                Go to My tickets
              </Button>
              <Button onClick={startOver}>Ask something else</Button>
            </Stack>
          </Paper>
        ) : (
          <>
            {questionCount > 0 && (canResolve || !error) && (
              <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
                {canResolve && (
                  <Button variant="contained" disabled={busy} onClick={resolveChat}>
                    {saving === 'resolve' ? 'Saving...' : 'This solved it'}
                  </Button>
                )}
                {!error && talkButton({ variant: 'outlined' })}
              </Stack>
            )}

            {limitReached ? (
              <Alert severity="info">
                <Typography variant="body2">
                  This chat has reached {QUESTIONS_MAX} questions. Talk to a person, or start a new chat.
                </Typography>
                <Button size="small" color="inherit" sx={{ mt: 1 }} disabled={busy} onClick={startOver}>
                  Start a new chat
                </Button>
              </Alert>
            ) : (
              <Stack
                component="form"
                spacing={1}
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
              >
                <FormField
                  label={questionCount > 0 ? 'Your message' : 'Your question'}
                  value={draft}
                  maxLength={MESSAGE_MAX_LENGTH}
                  helperText="Shift+Enter adds a new line"
                  multiline
                  minRows={2}
                  maxRows={8}
                  disabled={busy}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleKeyDown}
                />
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button type="submit" variant="contained" disabled={!draft.trim() || streaming || busy}>
                    {streaming ? 'Answering...' : 'Send'}
                  </Button>
                </Box>
              </Stack>
            )}
          </>
        )}
        <Box ref={endRef} />
      </Stack>

      <ConfirmDialog
        open={confirmOpen}
        title="Talk to a person?"
        message="We'll create a ticket with this chat, so our support team can see what you've already tried. They'll reply on the ticket page."
        confirmLabel="Create ticket"
        onConfirm={escalate}
        onClose={() => setConfirmOpen(false)}
      />
    </PageContainer>
  );
}

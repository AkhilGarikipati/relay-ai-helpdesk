// "Test the assistant" on the Knowledge base page: ask a question the way a customer would and
// watch the streamed answer, with the documents it used. Owner: Akhil.
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';

import { sourceChips, streamChat } from '../../api/chatStream';
import { AiMessageBlock, FormField } from '../../components/ui';

const QUESTION_MAX_LENGTH = 2000; // same limit as POST /api/chat

// Admins can fix these, so say what to check
const ADMIN_HINTS = {
  not_configured: 'The AI service is not configured on the server. Set LLM_API_KEY and restart the API.',
};

export default function AssistantTestBox() {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState([]);
  const [noAnswer, setNoAnswer] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState(null);
  const controllerRef = useRef(null);

  // Stop a running answer when the page closes
  useEffect(() => () => controllerRef.current?.abort(), []);

  async function ask() {
    const text = question.trim();
    if (!text || streaming) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    setAsked(text);
    setAnswer('');
    setSources([]);
    setNoAnswer(false);
    setStopped(false);
    setError(null);
    setStreaming(true);
    try {
      const result = await streamChat({
        message: text,
        signal: controller.signal,
        onToken: (piece) => setAnswer((prev) => prev + piece),
        onSources: setSources,
      });
      setNoAnswer(result.noAnswer);
    } catch (err) {
      if (err.name === 'AbortError') setStopped(true);
      else setError(err);
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      setStreaming(false);
    }
  }

  function handleKeyDown(event) {
    // Enter asks, Shift+Enter adds a new line
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      ask();
    }
  }

  return (
    <Paper
      variant="outlined"
      component="section"
      aria-labelledby="kb-test-heading"
      sx={{ p: { xs: 2, sm: 3 } }}
    >
      <Typography id="kb-test-heading" variant="h6" component="h2">
        Test the assistant
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
        Ask a question the way a customer would. The assistant answers only from documents that
        are Ready.
      </Typography>

      <Stack
        component="form"
        spacing={2}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          ask();
        }}
      >
        <FormField
          label="Question"
          value={question}
          maxLength={QUESTION_MAX_LENGTH}
          helperText="Press Enter to ask, Shift+Enter for a new line"
          multiline
          minRows={2}
          maxRows={6}
          disabled={streaming}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <Stack direction="row" spacing={1}>
          <Button type="submit" variant="contained" disabled={!question.trim() || streaming}>
            {streaming ? 'Asking...' : 'Ask'}
          </Button>
          {streaming && (
            <Button color="inherit" onClick={() => controllerRef.current?.abort()}>
              Stop
            </Button>
          )}
        </Stack>
      </Stack>

      {asked && (
        <Box sx={{ mt: 3 }} aria-live="polite" aria-busy={streaming}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, overflowWrap: 'anywhere' }}>
            You asked: {asked}
          </Typography>

          {(answer || streaming) && (
            <AiMessageBlock label="Assistant's answer" loading={streaming} sources={sourceChips(sources)}>
              {answer}
            </AiMessageBlock>
          )}

          {noAnswer && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              No ready document answered this question. Customers are offered &quot;Talk to a
              person&quot; here.
            </Typography>
          )}
          {stopped && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              You stopped the answer.
            </Typography>
          )}
          {error && (
            <Alert severity="error" sx={{ mt: 2, overflowWrap: 'anywhere' }}>
              {ADMIN_HINTS[error.code] || error.message}
            </Alert>
          )}
        </Box>
      )}
    </Paper>
  );
}

// AI chat: answers questions from the knowledge base, streamed as Server-Sent Events. Owner: Akhil.
// Any signed-in role may ask (the rate limit is in chat.routes.js). Nothing is stored here.
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { answerQuestion } = require('../services/rag.service');
const { LlmError } = require('../services/llm.service');
const { EmbeddingError } = require('../services/embedding.service');

const MESSAGE_MAX_LENGTH = 2000;
const HISTORY_MAX_ITEMS = 10;
const HISTORY_ROLES = ['user', 'assistant'];
const HEARTBEAT_MS = 15000; // keeps proxies from closing a quiet stream

// ---------- validation ----------

function readText(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError(400, 'Type a message first.', [{ field, message: 'Required' }]);
  }
  const text = value.trim();
  if (text.length > MESSAGE_MAX_LENGTH) {
    throw new ApiError(400, `Messages can be up to ${MESSAGE_MAX_LENGTH.toLocaleString('en-US')} characters.`, [
      { field, message: `Up to ${MESSAGE_MAX_LENGTH} characters` },
    ]);
  }
  return text;
}

function readHistory(value) {
  if (value === undefined) return [];
  const invalid = (message) => new ApiError(400, 'The conversation history is not valid.', [{ field: 'history', message }]);
  if (!Array.isArray(value)) throw invalid('Must be an array');
  if (value.length > HISTORY_MAX_ITEMS) throw invalid(`Up to ${HISTORY_MAX_ITEMS} messages`);

  return value.map((item, index) => {
    const field = `history[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw invalid(`${field} must be an object`);
    const extra = Object.keys(item).filter((key) => !['role', 'content'].includes(key));
    if (extra.length > 0) throw invalid(`${field} has unknown fields: ${extra.join(', ')}`);
    if (!HISTORY_ROLES.includes(item.role)) throw invalid(`${field}.role must be "user" or "assistant"`);
    if (typeof item.content !== 'string' || !item.content.trim()) throw invalid(`${field}.content is required`);
    if (item.content.trim().length > MESSAGE_MAX_LENGTH) {
      throw invalid(`${field}.content can be up to ${MESSAGE_MAX_LENGTH} characters`);
    }
    return { role: item.role, content: item.content.trim() };
  });
}

// ---------- errors inside the stream ----------

// What the browser is told when answering fails after the stream has started. The client always
// offers "Talk to a person" with these, so the customer is never stuck.
function streamError(err) {
  const code = err instanceof LlmError ? err.code : null;
  if (code === 'rate_limited' || (err instanceof EmbeddingError && err.status === 429)) {
    return {
      code: 'rate_limited',
      message: 'The assistant is busy right now. Please try again in a minute, or talk to a person.',
    };
  }
  if (code === 'not_configured') {
    return {
      code: 'not_configured',
      message: "The AI assistant isn't set up yet. Please talk to a person instead.",
    };
  }
  if (code === 'blocked') {
    return {
      code: 'blocked',
      message: "The assistant can't help with that question. Please talk to a person instead.",
    };
  }
  return {
    code: 'unavailable',
    message: "The AI assistant isn't available right now. Please try again later, or talk to a person.",
  };
}

// Logs what failed without secrets or customer text
function logFailure(err) {
  if (err instanceof LlmError || err instanceof EmbeddingError) {
    console.warn(`[chat] answer failed: ${err.name} ${err.code || ''}${err.status ? ` HTTP ${err.status}` : ''}`.trim());
  } else {
    console.error(`[chat] answer failed: ${String(err?.message || err).slice(0, 200)}`);
  }
}

// ---------- POST /api/chat ----------

const chat = asyncHandler(async (req, res) => {
  const body = pick(req.body, ['message', 'history']);
  const message = readText(body.message, 'message');
  const history = readHistory(body.history);

  // From here on the response is an event stream, so errors become "error" events
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // tells proxies such as nginx not to buffer the stream
  });
  res.flushHeaders();

  // The browser closed the connection before we finished: stop the AI call
  const abort = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) abort.abort();
  });

  const open = () => !res.writableEnded && !res.destroyed;
  const send = (event, data) => {
    if (open()) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const heartbeat = setInterval(() => {
    if (open()) res.write(': keep-alive\n\n');
  }, HEARTBEAT_MS);

  try {
    const result = await answerQuestion({
      question: message,
      history,
      signal: abort.signal,
      onToken: (text) => send('token', { text }),
    });
    send('sources', result.citations);
    send('done', { noAnswer: result.noAnswer });
  } catch (err) {
    if (!abort.signal.aborted) {
      logFailure(err);
      send('error', streamError(err));
    }
  } finally {
    clearInterval(heartbeat);
    if (open()) res.end();
  }
});

module.exports = { chat };

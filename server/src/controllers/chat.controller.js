// AI chat. Owner: Akhil.
// POST /api/chat answers questions from the knowledge base, streamed as Server-Sent Events. Any
// signed-in role may ask (the rate limit is in chat.routes.js) and nothing is stored: the chat is
// stateless. A ticket is created only when the customer finishes, with POST /api/chat/escalate
// ("Talk to a person") or POST /api/chat/resolve ("This solved it").
const crypto = require('node:crypto');
const Ticket = require('../models/Ticket');
const Message = require('../models/Message');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { sendSuccess } = require('../utils/response');
const { ROLES, TICKET_STATUS, TICKET_PRIORITY, SENDER_TYPE } = require('../constants');
const { answerQuestion, draftReply, triageAndSave } = require('../services/rag.service');
const sla = require('../services/sla.service'); // called as sla.computeSlaDueAt so tests can replace it
const { LlmError } = require('../services/llm.service');
const { EmbeddingError } = require('../services/embedding.service');
const notifyTicket = require('../services/ticketMail'); // the same email POST /api/tickets sends

const MESSAGE_MAX_LENGTH = 2000;
const HISTORY_MAX_ITEMS = 10;
const CONVERSATION_MAX_ITEMS = 20;
const SOURCES_MAX_ITEMS = 10;
const SOURCE_TITLE_MAX_LENGTH = 150; // KBDocument.title
const SOURCE_SNIPPET_MAX_LENGTH = 300; // snippets are about 200 characters
const SUBJECT_MAX_LENGTH = 150; // Ticket.subject
const DESCRIPTION_MAX_LENGTH = 5000; // Ticket.description
const FOLLOW_UP_PREVIEW_LENGTH = 200;
const DUPLICATE_WINDOW_MS = 10000;
const TURN_ROLES = ['user', 'assistant'];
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

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

function optionalText(value, field, maxLength, invalid) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw invalid(`${field} must be text`);
  if (value.trim().length > maxLength) throw invalid(`${field} can be up to ${maxLength} characters`);
  return value.trim();
}

// The knowledge-base excerpts an AI answer used, as the "sources" event sent them
function readSources(value, field, invalid) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw invalid(`${field} must be an array`);
  if (value.length > SOURCES_MAX_ITEMS) throw invalid(`${field} can have up to ${SOURCES_MAX_ITEMS} items`);

  return value.map((source, index) => {
    const at = `${field}[${index}]`;
    if (!isPlainObject(source)) throw invalid(`${at} must be an object`);
    const extra = Object.keys(source).filter((key) => !['document', 'chunk', 'title', 'snippet'].includes(key));
    if (extra.length > 0) throw invalid(`${at} has unknown fields: ${extra.join(', ')}`);
    if (!isObjectId(source.document)) throw invalid(`${at}.document must be a knowledge-base document id`);
    if (source.chunk !== undefined && !isObjectId(source.chunk)) {
      throw invalid(`${at}.chunk must be a knowledge-base chunk id`);
    }
    return {
      document: source.document,
      chunk: source.chunk,
      title: optionalText(source.title, `${at}.title`, SOURCE_TITLE_MAX_LENGTH, invalid),
      snippet: optionalText(source.snippet, `${at}.snippet`, SOURCE_SNIPPET_MAX_LENGTH, invalid),
    };
  });
}

// One turn of a conversation: { role, content } plus, for the conversation endpoints, sources on
// assistant turns
function readTurn(item, field, invalid, { withSources }) {
  if (!isPlainObject(item)) throw invalid(`${field} must be an object`);
  const allowed = withSources ? ['role', 'content', 'sources'] : ['role', 'content'];
  const extra = Object.keys(item).filter((key) => !allowed.includes(key));
  if (extra.length > 0) throw invalid(`${field} has unknown fields: ${extra.join(', ')}`);
  if (!TURN_ROLES.includes(item.role)) throw invalid(`${field}.role must be "user" or "assistant"`);
  if (typeof item.content !== 'string' || !item.content.trim()) throw invalid(`${field}.content is required`);
  if (item.content.trim().length > MESSAGE_MAX_LENGTH) {
    throw invalid(`${field}.content can be up to ${MESSAGE_MAX_LENGTH} characters`);
  }

  const turn = { role: item.role, content: item.content.trim() };
  if (!withSources) return turn;
  if (item.sources !== undefined && item.role !== 'assistant') {
    throw invalid(`${field}.sources is only allowed on assistant messages`);
  }
  turn.sources = readSources(item.sources, `${field}.sources`, invalid);
  return turn;
}

function readHistory(value) {
  if (value === undefined) return [];
  const invalid = (message) => new ApiError(400, 'The conversation history is not valid.', [{ field: 'history', message }]);
  if (!Array.isArray(value)) throw invalid('Must be an array');
  if (value.length > HISTORY_MAX_ITEMS) throw invalid(`Up to ${HISTORY_MAX_ITEMS} messages`);
  return value.map((item, index) => readTurn(item, `history[${index}]`, invalid, { withSources: false }));
}

// The whole chat the customer is turning into a ticket, oldest message first
function readConversation(value) {
  const invalid = (message) => new ApiError(400, 'The conversation is not valid.', [{ field: 'messages', message }]);
  if (value !== undefined && !Array.isArray(value)) throw invalid('Must be an array');
  if (!value?.length) {
    throw new ApiError(400, 'The conversation is empty. Ask a question first.', [
      { field: 'messages', message: 'Add at least one message' },
    ]);
  }
  if (value.length > CONVERSATION_MAX_ITEMS) {
    throw new ApiError(400, `A conversation can have up to ${CONVERSATION_MAX_ITEMS} messages.`, [
      { field: 'messages', message: `Up to ${CONVERSATION_MAX_ITEMS} messages` },
    ]);
  }

  const messages = value.map((item, index) => readTurn(item, `messages[${index}]`, invalid, { withSources: true }));
  if (!messages.some(({ role }) => role === 'user')) {
    throw new ApiError(400, 'The conversation has no message from you.', [
      { field: 'messages', message: 'Add at least one message with role "user"' },
    ]);
  }
  return messages;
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

// Logs what failed without secrets or customer text. what: "answer" or "draft"
function logFailure(err, what = 'answer') {
  if (err instanceof LlmError || err instanceof EmbeddingError) {
    console.warn(`[chat] ${what} failed: ${err.name} ${err.code || ''}${err.status ? ` HTTP ${err.status}` : ''}`.trim());
  } else {
    console.error(`[chat] ${what} failed: ${String(err?.message || err).slice(0, 200)}`);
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

// ---------- turning a conversation into a ticket ----------

const ESCALATE = 'escalate';
const RESOLVE = 'resolve';

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Cuts text at a word boundary and adds "…" when it is longer than maxLength
function clip(text, maxLength) {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

// Short title from the customer's first message
const makeSubject = (firstQuestion) => clip(oneLine(firstQuestion), SUBJECT_MAX_LENGTH);

// The first message, then a brief summary of the chat. Follow-up questions come last so that a
// long conversation loses only the end of that list when the text is cut to fit.
function makeDescription(messages, kind) {
  const [first, ...followUps] = messages.filter(({ role }) => role === 'user');
  const answers = messages.filter(({ role }) => role === 'assistant');
  const titles = [...new Set(answers.flatMap(({ sources }) => sources.map(({ title }) => title).filter(Boolean)))];

  const lines = [
    first.content,
    '',
    'Chat with the AI assistant before this ticket:',
    `- ${plural(followUps.length + 1, 'customer message')} and ${plural(answers.length, 'AI answer')}.`,
    kind === ESCALATE
      ? '- The customer asked to talk to a person.'
      : '- The customer said the AI answer solved the problem.',
  ];
  if (titles.length > 0) lines.push(`- Help articles the AI used: ${titles.join(', ')}.`);
  if (followUps.length > 0) {
    lines.push('- Follow-up questions:');
    for (const { content } of followUps) lines.push(`  - ${clip(oneLine(content), FOLLOW_UP_PREVIEW_LENGTH)}`);
  }
  return clip(lines.join('\n'), DESCRIPTION_MAX_LENGTH);
}

// A Mongoose validation error becomes a 400 with a readable message
function asBadRequest(err) {
  if (err?.name !== 'ValidationError') return err;
  const details = Object.values(err.errors || {}).map(({ path, message }) => ({ field: path, message }));
  return new ApiError(400, `The ticket could not be saved: ${details[0]?.message || 'a value is not valid'}.`, details);
}

// The SLA deadline from the shared helper, or undefined if it fails: a missing deadline must never
// stop a customer's ticket from being created
function slaDueAtOrNone(priority, from) {
  try {
    return sla.computeSlaDueAt(priority, from);
  } catch (err) {
    console.error(`[chat] could not compute the SLA deadline: ${err?.name || 'Error'}`);
    return undefined;
  }
}

// Creates the ticket the same way POST /api/tickets does, then saves the conversation on it in
// order. If saving the messages fails, the ticket is removed again so no half-saved ticket is left.
async function saveConversation({ customer, kind, subject, description, messages }) {
  const now = new Date();
  const fields =
    kind === ESCALATE
      ? { escalatedAt: now }
      : { status: TICKET_STATUS.RESOLVED, resolvedByAI: true, resolvedAt: now };

  // Chat tickets start with the default priority (the customer cannot set it; triage may change it
  // later and then recomputes the deadline). Like POST /api/tickets, the deadline counts from the
  // same createdAt the ticket is saved with. Tickets the AI resolved get one too, so every ticket
  // has a deadline; theirs is met at once.
  const priority = TICKET_PRIORITY.MEDIUM;
  const slaDueAt = slaDueAtOrNone(priority, now);

  let ticket;
  try {
    ticket = await Ticket.create({
      subject,
      description,
      customer,
      priority,
      createdAt: now,
      ...(slaDueAt && { slaDueAt }),
      ...fields,
    });
  } catch (err) {
    throw asBadRequest(err);
  }

  try {
    await Message.insertMany(
      messages.map(({ role, content, sources }, index) => ({
        ticket: ticket._id,
        senderType: role === 'user' ? SENDER_TYPE.CUSTOMER : SENDER_TYPE.AI,
        sender: role === 'user' ? customer : null,
        body: content,
        citations: sources,
        isInternal: false,
        // One millisecond apart, so the ticket page always lists them in the order they were said
        createdAt: new Date(now.getTime() + index),
      })),
    );
  } catch (err) {
    await Promise.allSettled([Message.deleteMany({ ticket: ticket._id }), Ticket.deleteOne({ _id: ticket._id })]);
    throw asBadRequest(err);
  }
  return ticket;
}

// Identifies a conversation for the duplicate guard: every message's role and text, in order,
// hashed. Sources are left out, and so is the endpoint, so the same chat sent with the other
// button is still recognised. The texts are already trimmed by readTurn.
function conversationFingerprint(messages) {
  const turns = messages.map(({ role, content }) => [role, content]);
  return crypto.createHash('sha256').update(JSON.stringify(turns)).digest('hex');
}

// Duplicate guard: a double click or a retried request must not create two tickets. A second
// request from the same customer with the same conversation (see conversationFingerprint) within
// DUPLICATE_WINDOW_MS gets the first ticket back (200 instead of 201), even while the first one is
// still being saved. If the second one asks for the other action (resolve after escalate, or the
// reverse), it gets 409. A different conversation that starts with the same question is a new
// ticket. Kept in memory, like the rate limiter: enough for one server process.
const recentTickets = new Map(); // `${customer}\n${fingerprint}` -> { kind, expiresAt, saving }

async function saveOnce(key, kind, save) {
  const now = Date.now();
  for (const [entryKey, entry] of recentTickets) {
    if (entry.expiresAt <= now) recentTickets.delete(entryKey);
  }

  const recent = recentTickets.get(key);
  if (recent) {
    if (recent.kind !== kind) {
      throw new ApiError(409, 'You just sent this conversation. You can find it in My tickets.');
    }
    return { ticket: await recent.saving, duplicate: true };
  }

  const entry = { kind, expiresAt: Infinity, saving: save() };
  recentTickets.set(key, entry);
  try {
    const ticket = await entry.saving;
    entry.expiresAt = Date.now() + DUPLICATE_WINDOW_MS;
    return { ticket, duplicate: false };
  } catch (err) {
    recentTickets.delete(key); // nothing was saved, so trying again must be allowed
    throw err;
  }
}

function conversationToTicket(kind) {
  return asyncHandler(async (req, res) => {
    const body = pick(req.body, ['messages']); // the customer cannot set status, priority or anything else
    const messages = readConversation(body.messages);
    if (kind === RESOLVE && !messages.some(({ role }) => role === 'assistant')) {
      throw new ApiError(400, "There's no AI answer to mark as solved yet.", [
        { field: 'messages', message: 'Add at least one message with role "assistant"' },
      ]);
    }

    const customer = req.user.id;
    const subject = makeSubject(messages.find(({ role }) => role === 'user').content);
    const description = makeDescription(messages, kind);
    const { ticket, duplicate } = await saveOnce(`${customer}\n${conversationFingerprint(messages)}`, kind, () =>
      saveConversation({ customer, kind, subject, description, messages }),
    );

    if (!duplicate) void notifyTicket(ticket, 'created'); // never throws; does nothing when email is not configured
    sendSuccess(res, { id: ticket.id, subject: ticket.subject, status: ticket.status }, duplicate ? 200 : 201);

    // AI triage of an escalated ticket starts only after the response is sent, so it never delays
    // or breaks escalation. It never throws and fills ticket.aiTriage a few seconds later. Tickets
    // the AI already resolved are not triaged.
    if (kind === ESCALATE && !duplicate) {
      void triageAndSave(ticket._id, { subject, description, conversation: messages });
    }
  });
}

// ---------- POST /api/chat/escalate and POST /api/chat/resolve ----------

// "Talk to a person": an open ticket for the support team, with the chat saved on it
const escalate = conversationToTicket(ESCALATE);

// "This solved it": a ticket that is already resolved by the AI, kept for the record and analytics
const resolve = conversationToTicket(RESOLVE);

// ---------- POST /api/chat/tickets/:id/draft ----------

// What the agent is told when the AI services fail. Never contains keys or prompts.
function draftErrorMessage(err) {
  const code = err instanceof LlmError ? err.code : null;
  if (code === 'rate_limited' || (err instanceof EmbeddingError && err.status === 429)) {
    return 'The AI is busy right now. Please try again in a minute, or write the reply yourself.';
  }
  if (code === 'not_configured') return "AI drafting isn't set up yet. Please write the reply yourself.";
  return "The AI couldn't draft a reply right now. Please try again later, or write the reply yourself.";
}

// An internal AI draft reply for the agent to edit and send. Agents and admins only (route);
// an agent only for a ticket assigned to them, an admin for any ticket.
const draft = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findById(req.params.id).select('status assignedAgent').lean();
  if (!ticket) throw new ApiError(404, 'Ticket not found.');
  if (req.user.role === ROLES.AGENT && String(ticket.assignedAgent) !== req.user.id) {
    throw new ApiError(403, 'Access denied');
  }
  if (ticket.status === TICKET_STATUS.RESOLVED || ticket.status === TICKET_STATUS.CLOSED) {
    throw new ApiError(409, `Can't draft a reply: this ticket is ${ticket.status}.`);
  }

  let message;
  try {
    message = await draftReply(ticket._id);
  } catch (err) {
    if (!(err instanceof LlmError || err instanceof EmbeddingError)) throw err;
    logFailure(err, 'draft');
    throw new ApiError(503, draftErrorMessage(err));
  }
  if (!message) throw new ApiError(404, 'Ticket not found.'); // deleted while drafting

  const { _id, body, citations, createdAt } = message.toObject();
  res.set('Cache-Control', 'private, no-store'); // internal content
  sendSuccess(res, { id: String(_id), body, citations, createdAt }, 201);
});

module.exports = { chat, escalate, resolve, draft };

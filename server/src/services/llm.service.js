// Talks to the chat LLM. Owner: Akhil.
// The ONLY file that knows which LLM provider we use: Google's Gemini API (free tier from
// Google AI Studio), called over REST with fetch. To switch models, change CHAT_MODEL.
//
//   for await (const text of streamChat({ system, messages, signal })) res.write(text);
//   const triage = await completeJson({ system, user, schemaDescription });
//
// messages: [{ role: 'user' | 'assistant', content: 'text' }], oldest first.
// signal (optional): an AbortSignal; aborting it cancels the request (for example when the
// browser disconnects). The call then rejects with the usual AbortError.
//
// Every other failure is an LlmError. Its message is safe to show to anyone (it never contains
// the key or the prompt) and its code says what happened:
//   not_configured  LLM_API_KEY is missing
//   rate_limited    the provider's rate limit or free-tier quota was reached (HTTP 429)
//   unavailable     the provider is down, overloaded or unreachable
//   rejected        the provider refused the request (bad key, unknown model, region...)
//   blocked         the provider's safety filters blocked the prompt or the answer
//   bad_response    the answer was empty, cut off or not valid JSON
//   timeout         no answer in time
const { setTimeout: sleep } = require('timers/promises');

// Flash-Lite: on the free tier gemini-3.8-flash often took 5-36 s to start answering, Flash-Lite about 1 s
const CHAT_MODEL = 'gemini-3.5-flash-lite';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const THINKING_LEVEL = 'LOW'; // less thinking = faster answers and fewer free-tier tokens
const DEFAULT_MAX_OUTPUT_TOKENS = 1024;

const RESPONSE_TIMEOUT_MS = 30000; // until the provider starts answering
const IDLE_TIMEOUT_MS = 30000; // longest pause between two streamed pieces
const TOTAL_TIMEOUT_MS = 90000; // the whole call
const RETRY_DELAY_MS = 1000;
const MAX_RETRY_WAIT_MS = 5000; // a 429 that asks us to wait longer fails straight away

const MESSAGES = {
  not_configured: 'The AI service is not configured.',
  rate_limited: 'The AI service is busy right now. Please try again in a minute.',
  unavailable: 'The AI service is unavailable right now. Please try again later.',
  rejected: 'The AI service refused the request.',
  blocked: 'The AI service could not answer this request.',
  bad_response: 'The AI service sent an unreadable answer. Please try again.',
  timeout: 'The AI service took too long to answer. Please try again.',
};

// Finish reasons that mean a safety or policy filter stopped the answer
const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'LANGUAGE',
]);

class LlmError extends Error {
  constructor(code, { status, retryAfterSeconds, retryable = false } = {}) {
    super(MESSAGES[code] || MESSAGES.unavailable);
    this.name = 'LlmError';
    this.code = MESSAGES[code] ? code : 'unavailable';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.retryable = retryable;
  }
}

function getApiKey() {
  const key = process.env.LLM_API_KEY;
  if (!key || !key.trim()) throw new LlmError('not_configured');
  return key.trim();
}

// ---------- request body ----------

// Gemini calls the assistant "model". Consecutive turns from the same side are merged, and the
// conversation must start with the user.
function toContents(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new TypeError('messages must be a non-empty array');
  }
  const contents = [];
  for (const { role, content } of messages) {
    if (!['user', 'assistant'].includes(role) || typeof content !== 'string' || !content.trim()) {
      throw new TypeError('each message needs role "user" or "assistant" and some text');
    }
    const geminiRole = role === 'assistant' ? 'model' : 'user';
    const last = contents[contents.length - 1];
    if (last?.role === geminiRole) last.parts[0].text += `\n\n${content}`;
    else if (contents.length > 0 || geminiRole === 'user') {
      contents.push({ role: geminiRole, parts: [{ text: content }] });
    }
  }
  if (contents.length === 0) throw new TypeError('messages must include a user message');
  return contents;
}

function buildBody({ system, messages, maxOutputTokens, json }) {
  const generationConfig = {
    maxOutputTokens: maxOutputTokens || DEFAULT_MAX_OUTPUT_TOKENS,
    thinkingConfig: { thinkingLevel: THINKING_LEVEL },
  };
  if (json) {
    generationConfig.responseMimeType = 'application/json';
    if (typeof json === 'object') generationConfig.responseJsonSchema = json;
  }
  const body = { contents: toContents(messages), generationConfig };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  return body;
}

// ---------- timeouts and cancelling ----------

// One AbortController per call. It aborts when the caller's signal aborts, or when a timer runs out.
function createCall(callerSignal) {
  const controller = new AbortController();
  let timedOut = false;
  let waitTimer = null;
  const expire = () => {
    timedOut = true;
    controller.abort();
  };
  const totalTimer = setTimeout(expire, TOTAL_TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  if (callerSignal?.aborted) controller.abort();
  else callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

  return {
    signal: controller.signal,
    get timedOut() {
      return timedOut;
    },
    // (Re)start the timer that fires if nothing arrives within ms
    expectWithin(ms) {
      clearTimeout(waitTimer);
      waitTimer = setTimeout(expire, ms);
    },
    end() {
      clearTimeout(totalTimer);
      clearTimeout(waitTimer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
      controller.abort(); // releases the connection if the answer was not read to the end
    },
  };
}

// Turns whatever went wrong into an LlmError, except a cancel by the caller, which stays an AbortError
function toLlmError(err, call, callerSignal) {
  if (err instanceof LlmError) return err;
  if (callerSignal?.aborted) return err;
  if (call.timedOut) return new LlmError('timeout');
  return new LlmError('unavailable');
}

// ---------- HTTP ----------

// "13s" or "1.5s" from Google's RetryInfo detail, or the Retry-After header
function retryAfterSeconds(details, header) {
  const info = details.find((d) => String(d?.['@type'] || '').endsWith('RetryInfo'));
  const fromInfo = Number.parseFloat(info?.retryDelay);
  if (Number.isFinite(fromInfo)) return fromInfo;
  const fromHeader = Number(header);
  return Number.isFinite(fromHeader) && fromHeader > 0 ? fromHeader : undefined;
}

async function errorFromResponse(response) {
  let details = [];
  let providerStatus = '';
  try {
    const body = await response.json();
    if (Array.isArray(body?.error?.details)) details = body.error.details;
    if (typeof body?.error?.status === 'string') providerStatus = body.error.status;
  } catch {
    // not JSON
  }
  const { status } = response;
  // Status codes only: never the key, the prompt or the provider's message
  console.warn(`[llm] ${CHAT_MODEL} answered HTTP ${status}${providerStatus ? ` ${providerStatus}` : ''}`);

  if (status === 429) {
    const wait = retryAfterSeconds(details, response.headers.get('retry-after'));
    return new LlmError('rate_limited', {
      status,
      retryAfterSeconds: wait,
      retryable: wait === undefined || wait * 1000 <= MAX_RETRY_WAIT_MS,
    });
  }
  if (status === 408 || status >= 500) return new LlmError('unavailable', { status, retryable: true });
  return new LlmError('rejected', { status }); // 400, 401, 403, 404...
}

// POST to the model, retrying once on 429, 5xx or a network error
async function post(method, body, call) {
  const apiKey = getApiKey();
  const url = `${API_BASE}/${encodeURIComponent(CHAT_MODEL)}:${method}`;
  for (let attempt = 1; ; attempt += 1) {
    call.expectWithin(RESPONSE_TIMEOUT_MS);
    let response;
    let error;
    try {
      response = await fetch(url, {
        method: 'POST',
        // The key goes in a header, never in the URL, so it can't end up in logs
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: call.signal,
      });
      if (response.ok) return response;
      error = await errorFromResponse(response);
    } catch (err) {
      if (call.signal.aborted) throw err;
      error = new LlmError('unavailable', { retryable: true });
    }
    if (!error.retryable || attempt >= 2) throw error;
    const waitMs = error.retryAfterSeconds !== undefined ? error.retryAfterSeconds * 1000 : RETRY_DELAY_MS;
    // eslint-disable-next-line no-await-in-loop
    await sleep(Math.min(waitMs, MAX_RETRY_WAIT_MS), undefined, { signal: call.signal });
  }
}

// The answer text in a response chunk, without any "thought" parts
function textOf(candidate) {
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  return parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

// Reads Server-Sent Events: each "data:" line is one JSON response chunk
async function* readEvents(stream, call) {
  const decoder = new TextDecoder();
  let buffer = '';
  const parse = (line) => {
    if (!line.startsWith('data:')) return null;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return null;
    try {
      return JSON.parse(payload);
    } catch {
      throw new LlmError('bad_response');
    }
  };
  for await (const bytes of stream) {
    call.expectWithin(IDLE_TIMEOUT_MS);
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) {
      const chunk = parse(line);
      if (chunk) yield chunk;
    }
  }
  const last = parse((buffer + decoder.decode()).trim());
  if (last) yield last;
}

// ---------- public API ----------

// Streams the answer as text pieces.
//   system: instructions; messages: the conversation; maxOutputTokens: optional cap
async function* streamChat({ system, messages, signal, maxOutputTokens } = {}) {
  const call = createCall(signal);
  try {
    const body = buildBody({ system, messages, maxOutputTokens });
    const response = await post('streamGenerateContent?alt=sse', body, call);
    call.expectWithin(IDLE_TIMEOUT_MS);

    let produced = false;
    let finishReason = null;
    for await (const chunk of readEvents(response.body, call)) {
      if (chunk.error) throw new LlmError(chunk.error.code === 429 ? 'rate_limited' : 'unavailable');
      if (chunk.promptFeedback?.blockReason) throw new LlmError('blocked');
      const candidate = chunk.candidates?.[0];
      const text = textOf(candidate);
      if (text) {
        produced = true;
        yield text;
      }
      if (candidate?.finishReason) finishReason = candidate.finishReason;
    }
    // Gemini sends no end marker: the last chunk carries finishReason, then the stream closes
    if (!finishReason) throw new LlmError('bad_response');
    if (!produced) {
      throw new LlmError(BLOCKED_FINISH_REASONS.has(finishReason) ? 'blocked' : 'bad_response');
    }
  } catch (err) {
    throw toLlmError(err, call, signal);
  } finally {
    call.end();
  }
}

function parseJsonObject(text) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  let value;
  try {
    value = JSON.parse(cleaned);
  } catch {
    throw new LlmError('bad_response');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LlmError('bad_response');
  return value;
}

// Asks for one JSON object and returns it parsed. The caller must still validate every field:
// the provider does not enforce lengths or every schema rule.
//   schemaDescription: plain-text description of the fields, added to the instructions
//   schema (optional): a JSON Schema object the provider uses to shape the output
async function completeJson({ system, user, schemaDescription, schema, signal, maxOutputTokens = 512 } = {}) {
  const call = createCall(signal);
  try {
    const instructions = [
      system,
      'Reply with one JSON object only, with no other text.',
      schemaDescription,
    ]
      .filter(Boolean)
      .join('\n\n');
    const body = buildBody({
      system: instructions,
      messages: [{ role: 'user', content: user }],
      maxOutputTokens,
      json: schema || true,
    });
    const response = await post('generateContent', body, call);

    let data;
    try {
      data = await response.json();
    } catch {
      throw new LlmError('bad_response');
    }
    if (data?.promptFeedback?.blockReason) throw new LlmError('blocked');
    const candidate = data?.candidates?.[0];
    const text = textOf(candidate);
    if (!text) {
      throw new LlmError(BLOCKED_FINISH_REASONS.has(candidate?.finishReason) ? 'blocked' : 'bad_response');
    }
    return parseJsonObject(text);
  } catch (err) {
    throw toLlmError(err, call, signal);
  } finally {
    call.end();
  }
}

module.exports = {
  streamChat,
  completeJson,
  LlmError,
  CHAT_MODEL,
};

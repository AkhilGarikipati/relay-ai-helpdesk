// Streams an answer from POST /api/chat (Server-Sent Events). Owner: Akhil.
// The one exception to "call the backend only through api/client.js": axios can't read a streamed
// response in the browser. This uses the same base URL and token as api/client.js, and handles a
// 401 the same way (clears the token and dispatches relay:unauthorized).
//
//   const { answer, sources, noAnswer } = await streamChat({
//     message: 'How do I reset my password?',
//     history: [{ role: 'user', content: '...' }, { role: 'assistant', content: '...' }],
//     signal: controller.signal, // optional, to stop the answer
//     onToken: (text) => setAnswer((prev) => prev + text),
//     onSources: (sources) => setSources(sources),
//   });
//
// On failure it throws an Error whose message is safe to show. err.status is the HTTP status
// (400, 401, 429...) and err.code is the server's code for errors inside the stream
// ("rate_limited", "not_configured", "blocked", "unavailable"). Stopping it throws an AbortError.
import api, { getToken, setToken } from './client';

function chatError(message, { status, code } = {}) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.isChatError = true;
  return error;
}

// One event block: "event: name" plus "data: ..." lines
function parseEvent(block) {
  let event = 'message';
  const data = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith(':')) continue; // keep-alive comment
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  if (data.length === 0) return null;
  try {
    return { event, data: JSON.parse(data.join('\n')) };
  } catch {
    return null;
  }
}

export async function streamChat({ message, history = [], signal, onToken, onSources } = {}) {
  const token = getToken();
  let response;
  try {
    response = await fetch(`${api.defaults.baseURL}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ message, history }),
      credentials: 'include',
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw chatError('Cannot reach the server. Check that the API is running on port 5000.');
  }

  if (!response.ok) {
    if (response.status === 401 && token && getToken() === token) {
      setToken(null);
      window.dispatchEvent(new Event('relay:unauthorized'));
    }
    let serverMessage;
    try {
      serverMessage = (await response.json())?.error?.message;
    } catch {
      // not JSON
    }
    throw chatError(serverMessage || `Request failed (${response.status})`, { status: response.status });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let answer = '';
  let sources = [];
  let result = null;

  const handle = ({ event, data }) => {
    if (event === 'token' && typeof data?.text === 'string') {
      answer += data.text;
      onToken?.(data.text);
    } else if (event === 'sources') {
      sources = Array.isArray(data) ? data : [];
      onSources?.(sources);
    } else if (event === 'done') {
      result = { answer, sources, noAnswer: Boolean(data?.noAnswer) };
    } else if (event === 'error') {
      throw chatError(data?.message || "The AI assistant isn't available right now.", {
        status: response.status,
        code: data?.code,
      });
    }
  };

  try {
    while (!result) {
      // eslint-disable-next-line no-await-in-loop
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let end = buffer.search(/\r?\n\r?\n/);
      while (end !== -1 && !result) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end).replace(/^\r?\n\r?\n/, '');
        const parsed = parseEvent(block);
        if (parsed) handle(parsed);
        end = buffer.search(/\r?\n\r?\n/);
      }
    }
  } catch (err) {
    if (err.name === 'AbortError' || err.isChatError) throw err;
    throw chatError('The connection to the server was lost. Please try again.');
  } finally {
    reader.cancel().catch(() => {});
  }

  if (!result) throw chatError('The answer was cut off. Please try again.');
  return result;
}

// One chip per cited document, for AiMessageBlock's sources prop
export function sourceChips(sources = []) {
  const seen = new Set();
  return sources
    .filter((source) => source?.document && source.title && !seen.has(source.document) && seen.add(source.document))
    .map((source) => ({ id: source.document, title: source.title }));
}

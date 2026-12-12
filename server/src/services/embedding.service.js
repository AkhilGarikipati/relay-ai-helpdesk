// Turns text into embedding vectors with Voyage AI (https://docs.voyageai.com).
// Owner: Akhil. The only file that knows which embedding provider we use.
//
//   const vectors = await embedTexts(['chunk one', 'chunk two']); // for KB chunks
//   const vector = await embedQuery('How do I reset my password?'); // for a user question
//
// EMBEDDING_DIMENSIONS must match "numDimensions" in the Atlas index kb_vector_index
// (see docs/atlas-vector-search.md). Changing the model or size means re-uploading every document.

const EMBEDDING_MODEL = 'voyage-4-lite';
const EMBEDDING_DIMENSIONS = 1024;
const API_URL = 'https://api.voyageai.com/v1/embeddings';

const BATCH_SIZE = 32; // texts per request; chunks are ~600 tokens, so ~20K tokens per request
const MAX_ATTEMPTS = 3; // first try + 2 retries
const RETRY_BASE_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 30000;

// Thrown for any embedding failure. The message is safe to show to an admin (never contains the key).
class EmbeddingError extends Error {
  constructor(message, { status, retryable = false, retryAfterMs } = {}) {
    super(message);
    this.name = 'EmbeddingError';
    this.status = status;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getApiKey() {
  const key = process.env.EMBEDDING_API_KEY;
  if (!key || !key.trim()) {
    throw new EmbeddingError(
      'EMBEDDING_API_KEY is not set. Add your Voyage AI key to server/.env.',
    );
  }
  return key.trim();
}

function errorForStatus(status, retryAfterHeader) {
  if (status === 401 || status === 403) {
    return new EmbeddingError(
      'The embedding service rejected the API key. Check EMBEDDING_API_KEY.',
      {
        status,
      },
    );
  }
  if (status === 429) {
    const seconds = Number(retryAfterHeader);
    return new EmbeddingError(
      'The embedding service rate limit was reached. Try again in a minute.',
      {
        status,
        retryable: true,
        retryAfterMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined,
      },
    );
  }
  if (status >= 500) {
    return new EmbeddingError('The embedding service is unavailable. Try again later.', {
      status,
      retryable: true,
    });
  }
  return new EmbeddingError(`The embedding service refused the request (HTTP ${status}).`, {
    status,
  });
}

// One HTTP call for up to BATCH_SIZE texts.
async function requestEmbeddings(texts, inputType, apiKey) {
  let response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        input: texts,
        model: EMBEDDING_MODEL,
        input_type: inputType,
        output_dimension: EMBEDDING_DIMENSIONS,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    // Network error or timeout
    throw new EmbeddingError('Could not reach the embedding service.', { retryable: true });
  }

  if (!response.ok) throw errorForStatus(response.status, response.headers.get('retry-after'));

  let body;
  try {
    body = await response.json();
  } catch {
    throw new EmbeddingError('The embedding service sent an unreadable response.', {
      retryable: true,
    });
  }

  const data = Array.isArray(body?.data) ? body.data : [];
  const vectors = [...data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
  const valid =
    vectors.length === texts.length &&
    vectors.every((v) => Array.isArray(v) && v.length === EMBEDDING_DIMENSIONS);
  if (!valid) {
    throw new EmbeddingError('The embedding service returned vectors of the wrong size.');
  }
  return vectors;
}

async function requestWithRetry(texts, inputType, apiKey) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await requestEmbeddings(texts, inputType, apiKey);
    } catch (err) {
      if (!err.retryable || attempt >= MAX_ATTEMPTS) throw err;
      await sleep(err.retryAfterMs ?? RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
    }
  }
}

function assertTexts(texts) {
  if (!Array.isArray(texts) || texts.some((t) => typeof t !== 'string' || !t.trim())) {
    throw new EmbeddingError('Embedding input must be non-empty strings.');
  }
}

// Embeds knowledge-base text in batches. Returns one vector per input, in the same order.
async function embedTexts(texts) {
  assertTexts(texts);
  const apiKey = getApiKey();
  const all = [];
  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    // Batches run one after another to stay under the provider's rate limit
    // eslint-disable-next-line no-await-in-loop
    const vectors = await requestWithRetry(
      texts.slice(start, start + BATCH_SIZE),
      'document',
      apiKey,
    );
    all.push(...vectors);
  }
  return all;
}

// Embeds a user's question for vector search.
async function embedQuery(text) {
  assertTexts([text]);
  const [vector] = await requestWithRetry([text], 'query', getApiKey());
  return vector;
}

module.exports = {
  embedTexts,
  embedQuery,
  EmbeddingError,
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  BATCH_SIZE,
};

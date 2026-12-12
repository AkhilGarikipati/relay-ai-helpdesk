// Knowledge-base ingestion: check an uploaded file, extract its text, split it into chunks,
// embed the chunks and save them as KBChunk documents. Owner: Akhil.
//
//   const { extension, mimeType } = validateUpload(req.file); // throws ApiError(400) for a bad file
//   ingestDocument(doc._id, req.file.buffer, extension);      // background job, never throws
//
// A document goes processing -> ready (with chunkCount) or processing -> failed (with errorMessage).
const path = require('path');
const { PDFParse } = require('pdf-parse');
const KBDocument = require('../models/KBDocument');
const KBChunk = require('../models/KBChunk');
const ApiError = require('../utils/ApiError');
const { KB_DOC_STATUS } = require('../constants');
const { embedTexts, EmbeddingError } = require('./embedding.service');

const MAX_FILE_SIZE_MB = 5; // the client's FileDropzone uses the same limit
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

// Extension -> MIME types accepted for it (the first one is what we store). Browsers often send
// application/octet-stream for .md, so text files are also checked by content (UTF-8, no binary).
const MARKDOWN_TYPES = [
  'text/markdown',
  'text/x-markdown',
  'text/plain',
  'application/octet-stream',
];
const ALLOWED_TYPES = {
  '.pdf': ['application/pdf'],
  '.md': MARKDOWN_TYPES,
  '.markdown': MARKDOWN_TYPES,
  '.txt': ['text/plain'],
};
const ACCEPTED_EXTENSIONS = Object.keys(ALLOWED_TYPES);

// About 4 characters per token, so a chunk is roughly 500-700 tokens.
const CHUNK_TARGET_CHARS = 2400;
const CHUNK_OVERLAP_CHARS = 300; // ~12%: the end of a chunk is repeated at the start of the next
const MIN_SECTION_CHARS = 1000; // a heading starts a new chunk once the current one is this long
const MIN_TEXT_CHARS = 20; // less readable text than this counts as "no text"
const MAX_CHUNKS = 1000; // ~2.4M characters; protects the embedding quota

// A document still "processing" after this long was interrupted (for example a server restart)
const STALE_PROCESSING_MS = 15 * 60 * 1000;

const HEADING = /^#{1,6}\s/;

// A failure whose message is safe to show to an admin.
class IngestionError extends Error {}

// ---------- Upload checks (run before the document is created) ----------

function decodeUtf8(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer); // also drops a leading BOM
  } catch {
    return null;
  }
}

// Checks the extension, the MIME type and the file's actual content. Never trusts the name alone.
function validateUpload(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new ApiError(400, 'Choose a file to upload in the "file" field.');
  }

  const extension = path.extname(String(file.originalname || '')).toLowerCase();
  const allowedMimeTypes = ALLOWED_TYPES[extension];
  if (!allowedMimeTypes) {
    throw new ApiError(
      400,
      'Only PDF, Markdown (.md, .markdown) and text (.txt) files are accepted.',
    );
  }

  const mimeType = String(file.mimetype || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!allowedMimeTypes.includes(mimeType)) {
    throw new ApiError(400, `The file type does not match its ${extension} extension.`);
  }

  if (file.buffer.length === 0) throw new ApiError(400, 'The file is empty.');
  if (file.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(400, `The file is larger than ${MAX_FILE_SIZE_MB} MB.`);
  }

  if (extension === '.pdf') {
    // Real PDFs start with "%PDF-" (readers allow it anywhere in the first 1 KB)
    if (file.buffer.subarray(0, 1024).indexOf('%PDF-') === -1) {
      throw new ApiError(400, 'This file is not a valid PDF.');
    }
  } else {
    const text = decodeUtf8(file.buffer);
    if (text === null || text.includes('\u0000')) {
      throw new ApiError(400, 'This file is not readable text. Save it as UTF-8 Markdown or text.');
    }
    if (!text.trim()) throw new ApiError(400, 'The file is empty.');
  }

  return { extension, mimeType: allowedMimeTypes[0] };
}

// ---------- Text extraction ----------

async function extractText(buffer, extension) {
  if (extension !== '.pdf') return decodeUtf8(buffer) ?? '';

  // Copy into a Uint8Array: pdf.js wants one, and may take ownership of what it is given
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return result.text || '';
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new IngestionError(
        'This PDF is password-protected. Remove the password and upload it again.',
      );
    }
    throw new IngestionError('This PDF could not be read. It may be damaged.');
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function normalizeText(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/^-- \d+ of \d+ --$/gm, '') // page markers that pdf-parse adds between pages
    .replace(/[^\S\n]+/g, ' ') // collapse spaces and tabs, keep line breaks
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- Chunking ----------

// Paragraphs (separated by blank lines). A Markdown heading starts a new block and stays
// attached to the text under it.
function splitBlocks(text) {
  const blocks = [];
  let lines = [];
  const flush = () => {
    if (lines.length) blocks.push(lines.join('\n'));
    lines = [];
  };
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      flush();
    } else {
      if (HEADING.test(line)) flush();
      lines.push(line);
    }
  }
  flush();
  return blocks;
}

// Cuts at spaces when a single sentence is longer than maxChars.
function hardSplit(text, maxChars) {
  const parts = [];
  let rest = text;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf(' ', maxChars);
    if (cut <= 0) cut = maxChars;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

// Cuts a block longer than maxChars at sentence ends.
function splitLongBlock(block, maxChars) {
  if (block.length <= maxChars) return [block];
  const pieces = [];
  let current = '';
  const sentences = block.split(/(?<=[.!?])\s+/).flatMap((s) => hardSplit(s, maxChars));
  for (const sentence of sentences) {
    if (current && current.length + 1 + sentence.length > maxChars) {
      pieces.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

// The last ~CHUNK_OVERLAP_CHARS of a chunk, starting at a word boundary.
function overlapTail(chunk) {
  const tail = chunk.slice(-CHUNK_OVERLAP_CHARS);
  const firstSpace = tail.search(/\s/);
  return (firstSpace === -1 ? tail : tail.slice(firstSpace)).trim();
}

// Packs paragraphs into ~CHUNK_TARGET_CHARS chunks. Chunks inside a section overlap by
// ~CHUNK_OVERLAP_CHARS; a new section (heading) starts a clean chunk.
function chunkText(text) {
  const pieces = splitBlocks(text).flatMap((block) => splitLongBlock(block, CHUNK_TARGET_CHARS));
  const chunks = [];
  let current = '';
  for (const piece of pieces) {
    const newSection = HEADING.test(piece) && current.length >= MIN_SECTION_CHARS;
    const tooLong = current.length + 2 + piece.length > CHUNK_TARGET_CHARS;
    if (current && (newSection || tooLong)) {
      chunks.push(current);
      const overlap = newSection ? '' : overlapTail(current);
      current = overlap ? `${overlap}\n\n${piece}` : piece;
    } else {
      current = current ? `${current}\n\n${piece}` : piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// ---------- Background job ----------

const isPending = (documentId) =>
  KBDocument.exists({ _id: documentId, status: KB_DOC_STATUS.PROCESSING });

async function markFailed(documentId, err) {
  const safe = err instanceof IngestionError || err instanceof EmbeddingError;
  const message = safe
    ? err.message
    : 'Something went wrong while processing this document. Delete it and upload it again.';
  if (!(err instanceof IngestionError)) {
    console.error(`KB ingestion failed for document ${documentId}: ${err?.message}`);
  }
  try {
    await KBChunk.deleteMany({ document: documentId });
    await KBDocument.updateOne(
      { _id: documentId, status: KB_DOC_STATUS.PROCESSING },
      { status: KB_DOC_STATUS.FAILED, errorMessage: message, chunkCount: 0 },
    );
  } catch (cleanupErr) {
    console.error(`Could not mark KB document ${documentId} as failed: ${cleanupErr.message}`);
  }
}

// Runs after the upload response is sent. It never throws: every problem ends as status "failed"
// with a message that is safe to show to an admin.
async function ingestDocument(documentId, buffer, extension) {
  try {
    const text = normalizeText(await extractText(buffer, extension));
    if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) {
      throw new IngestionError(
        extension === '.pdf'
          ? 'No text found in this PDF. It may be a scanned image. Upload a PDF with selectable text, or a Markdown file.'
          : 'The file has no readable text.',
      );
    }

    const chunks = chunkText(text);
    if (chunks.length > MAX_CHUNKS) {
      throw new IngestionError(
        'This document is too long. Split it into smaller files and upload them separately.',
      );
    }

    const vectors = await embedTexts(chunks);

    // The admin may have deleted the document while it was being embedded
    if (!(await isPending(documentId))) return;

    await KBChunk.insertMany(
      chunks.map((chunkTextValue, chunkIndex) => ({
        document: documentId,
        chunkIndex,
        text: chunkTextValue,
        embedding: vectors[chunkIndex],
      })),
    );

    const { matchedCount } = await KBDocument.updateOne(
      { _id: documentId, status: KB_DOC_STATUS.PROCESSING },
      {
        $set: { status: KB_DOC_STATUS.READY, chunkCount: chunks.length },
        $unset: { errorMessage: 1 },
      },
    );
    // Deleted or timed out in the meantime: don't leave orphan chunks behind
    if (matchedCount === 0) await KBChunk.deleteMany({ document: documentId });
  } catch (err) {
    await markFailed(documentId, err);
  }
}

// A server restart during ingestion would leave a document "processing" forever.
// The list and detail endpoints call this first, so nothing stays stuck.
async function failStaleDocuments() {
  const cutoff = new Date(Date.now() - STALE_PROCESSING_MS);
  const stale = await KBDocument.find({
    status: KB_DOC_STATUS.PROCESSING,
    createdAt: { $lt: cutoff },
  })
    .select('_id')
    .lean();
  if (stale.length === 0) return;

  const ids = stale.map((doc) => doc._id);
  await KBChunk.deleteMany({ document: { $in: ids } });
  await KBDocument.updateMany(
    { _id: { $in: ids }, status: KB_DOC_STATUS.PROCESSING },
    {
      status: KB_DOC_STATUS.FAILED,
      chunkCount: 0,
      errorMessage: 'Processing was interrupted. Delete this document and upload it again.',
    },
  );
}

module.exports = {
  validateUpload,
  ingestDocument,
  failStaleDocuments,
  chunkText,
  normalizeText,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  ACCEPTED_EXTENSIONS,
};

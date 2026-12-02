// DRAFT SCHEMA: a small piece of a KBDocument plus its embedding vector. Owner: Akhil.
//
// Atlas Vector Search index (create in Atlas UI > Search > Create index > JSON editor,
// collection "kbchunks", index name "kb_vector_index"):
// {
//   "fields": [
//     { "type": "vector", "path": "embedding", "numDimensions": <your embedding model's size>, "similarity": "cosine" },
//     { "type": "filter", "path": "document" }
//   ]
// }
const mongoose = require('mongoose');

const kbChunkSchema = new mongoose.Schema(
  {
    document: { type: mongoose.Schema.Types.ObjectId, ref: 'KBDocument', required: true, index: true },
    chunkIndex: { type: Number, required: true }, // position inside the document
    text: { type: String, required: true },
    // Large array of numbers, so it is excluded from normal queries by default
    embedding: { type: [Number], required: true, select: false },
  },
  { timestamps: true },
);

module.exports = mongoose.model('KBChunk', kbChunkSchema);

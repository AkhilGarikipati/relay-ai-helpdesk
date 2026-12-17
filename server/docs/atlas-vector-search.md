# Atlas Vector Search index for the knowledge base

The AI assistant finds relevant help-article chunks with MongoDB Atlas Vector Search. Atlas needs
one vector index on the `kbchunks` collection. It is created once, by hand, in the Atlas UI.

## The index

| Setting    | Value                                          |
| ---------- | ---------------------------------------------- |
| Database   | the one in `MONGODB_URI` (for example `relay`) |
| Collection | `kbchunks`                                     |
| Index name | `kb_vector_index`                              |
| Type       | Vector Search, JSON editor                     |

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1024,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "document"
    }
  ]
}
```

`numDimensions` is 1024 because chunks are embedded with Voyage AI `voyage-4-lite` at 1024
dimensions (`EMBEDDING_MODEL` and `EMBEDDING_DIMENSIONS` in `src/services/embedding.service.js`).
The `document` filter field lets a search be limited to particular knowledge-base documents.

## Create it

1. Upload one document on the Knowledge base page (or in Swagger) so the `kbchunks` collection
   exists. You can also create the empty collection in Atlas > Data Explorer.
2. In Atlas, open your cluster and go to **Search & Vector Search** (older UI: **Atlas Search**).
3. Click **Create Search Index**, choose **Vector Search**, then the **JSON Editor**.
4. Pick the database and the `kbchunks` collection, set the index name to `kb_vector_index`, and
   paste the JSON above.
5. Create it and wait until its status is **Active** (usually under a minute for a small
   collection).

## If the embedding model changes

The vector size is fixed in the index. If you change the embedding model or its dimensions:
delete every knowledge-base document, update `numDimensions` here and in Atlas, then upload the
documents again. Vectors of different sizes cannot be searched together.

## Tuning the similarity threshold

The chat only answers from excerpts whose Atlas `vectorSearchScore` is at least
`SIMILARITY_THRESHOLD` in `src/services/rag.service.js`. For cosine similarity Atlas reports
`score = (1 + cosine) / 2`, so scores run from 0 to 1 and unrelated text still scores about 0.5.
If nothing reaches the threshold, the assistant says it couldn't find the answer without calling
the LLM at all.

The current value, 0.65, comes from a small test with `voyage-4-lite`: questions the articles
answered scored 0.69 to 0.81, unrelated questions 0.53 to 0.63. To tune it for your articles:

1. Write down about ten questions your articles answer and ten they don't.
2. Run each through `$vectorSearch` without the threshold (same pipeline as `retrieve()`, minus the
   `$match` on `score`) and note the best score.
3. Pick a value between the lowest score of the answered questions and the highest score of the
   others. Too high and good questions get "I couldn't find that"; too low and the LLM is called
   for questions it cannot answer (it should then reply that it couldn't find it, but that costs a
   request).
4. Re-check after adding many new articles or changing the embedding model.

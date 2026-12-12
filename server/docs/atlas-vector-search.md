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

# services/

Business logic that is not tied to one HTTP request lives here, so controllers stay short
and the same logic can be reused (for example by a controller AND a Socket.io handler).

Planned files (create yours on your feature branch):

| File | Owner | What it does |
|---|---|---|
| `llm.service.js` | Akhil | Calls the LLM API (chat, streaming, structured output) |
| `embedding.service.js` | Akhil | Turns text into embedding vectors |
| `ingestion.service.js` | Akhil | Parse uploaded file, chunk it, embed chunks, save KBChunks |
| `rag.service.js` | Akhil | Vector search + answer with citations; triage; draft replies |
| `upload.service.js` | Mingzhi | Cloudinary upload/delete with type and size validation |
| `email.service.js` | Mingzhi | Sends emails via Resend/SendGrid (Aman's SLA alerts reuse it) |
| `sla.service.js` | Aman | Computes SLA due dates, finds breaches |
| `socket.js` | Aman | Socket.io setup and live-chat events (auth via Ziang's helper) |

Rule of thumb: controllers handle `req`/`res`; services never touch `req`/`res`.

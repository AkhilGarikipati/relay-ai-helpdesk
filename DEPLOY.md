# Deploying Relay

Relay runs as **one Node.js web service**. With `NODE_ENV=production` the Express server serves the REST API (`/api`), Swagger (`/docs`), Socket.io and the built React app from the same URL, so no CORS setup is needed. Any Node host works; the setting names below are Render's.

## What it needs

- **Node.js 22.** pdf-parse needs Node 20.16 or newer, so set `NODE_VERSION=22` on the host.
- **The shared MongoDB Atlas cluster**, with the [Atlas steps](#atlas) below done.
- **One instance.** Rate limits, the chat's duplicate guard and Socket.io rooms live in memory.

## Host settings

| Setting | Value |
|---|---|
| Root directory | The repository root (leave empty) |
| Build command | `npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | Environment variable `NODE_VERSION` = `22` |

`npm run build` installs the client with its build tools, builds it into `client/dist` and installs the server. `npm start` runs `node server.js` in `server/`, which listens on the `PORT` the host provides.

## Environment variables

Enter these in the host's dashboard and never commit them. `server/.env.example` has the same names.

**Required**

| Name | Purpose |
|---|---|
| `NODE_ENV` | `production`. Serves the built client, trusts the host's proxy and hides the details of unexpected errors. |
| `MONGODB_URI` | Connection string for the shared Atlas cluster. |
| `JWT_SECRET` | A random string of at least 32 characters that signs sign-in tokens. Sign-in fails if it is shorter. |
| `CLIENT_URL` | The live URL, such as `https://your-service.onrender.com`, with no trailing slash. CORS and Socket.io allow this origin. |
| `DEMO_PASSWORD` | The demo accounts' password, as in `server/.env.example`. Only `npm run seed` reads it; the running server does not. |

**Optional.** The app starts without them; the feature shows a friendly message or is skipped.

| Name | Purpose, and what happens without it |
|---|---|
| `LLM_API_KEY` | Gemini key for chat answers, AI triage and drafted replies. Without it the chat says the assistant isn't set up and offers a person, drafting asks the agent to write the reply, and triage saves default values. |
| `EMBEDDING_API_KEY` | Voyage AI key for knowledge-base search. Without it, knowledge-base uploads are marked failed and the chat says the assistant isn't available. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Ticket image storage. Without all three, images (up to 5 MB) are stored in MongoDB instead. |
| `RESEND_API_KEY`, `TICKET_EMAIL_FROM` | Ticket notification emails. Without both, no email is sent. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For Google sign-in, which is not built yet. The server does not read them today. |

Do not set `PORT` (the host provides it) or `VITE_API_URL` (the built client calls `/api` on its own origin).

## Atlas

1. **Network Access:** free hosts have no fixed outbound IP address, so for the class demo allow `0.0.0.0/0` (access from anywhere). The database user's password then protects the cluster, so keep `MONGODB_URI` secret.
2. **Vector Search index:** `kb_vector_index` must exist on `relay.kbchunks`, or the assistant finds nothing in the knowledge base. See [server/docs/atlas-vector-search.md](server/docs/atlas-vector-search.md).
3. **Do not run `npm run seed` on production.** The demo users already exist in the shared database, and the seed script refuses to run with `NODE_ENV=production`.

## Check the deployment

- `GET /api/health` returns `"status": "ok"` and `"db": "connected"` without signing in.
- The live URL shows the sign-in page, and a refresh on a deep link such as `/tickets/123` still loads the app.
- `/docs` shows Swagger, and "Try it out" calls the live URL.
- The assistant answers only from documents uploaded on the Knowledge base page (admin). With none ready, it replies that it couldn't find the answer in the help articles.

## Notes

- **Socket.io** connects to the same origin at `/socket.io`. It starts with HTTP long-polling and upgrades to a WebSocket when the host allows it (Render does).
- **First request:** on free plans the service sleeps after about 15 minutes without traffic, and the next request can take up to a minute while it wakes. Open the site a minute before a demo.
- **Try production locally:** run `npm run build`, then start the server with `NODE_ENV=production` and `PORT=5055` set, and open http://localhost:5055.

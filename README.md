# Relay: AI customer support helpdesk

INFO 6150 final project, Fall 2026. Working name "Relay": the AI handles a support question first and relays it to a human agent when needed.

> **Status: base scaffold.** The structure, conventions and shared pieces are in place. Every page is a placeholder that lists its owner and what to build. Read [CONTRIBUTING.md](CONTRIBUTING.md) before writing code.

## What it does

Customers ask for help and an AI assistant answers from the company's knowledge base, citing its sources. If the answer doesn't solve it, the customer escalates to a human. Agents work a priority queue with AI triage and AI-drafted replies, and chat with customers live. Admins manage the knowledge base, users and SLA rules, and see support analytics.

| Role | Main flow |
|---|---|
| Customer | Sign in → describe problem → AI answers with sources → talk to a person → live chat → rate support |
| Agent | Sign in → ticket queue → claim ticket → edit AI-drafted reply → send → resolve |
| Admin | Sign in → upload knowledge-base documents → test the assistant → manage users and SLA rules → view analytics |

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite, Material UI, React Router, Axios |
| Backend | Node.js, Express (MVC), REST, Swagger UI at `/docs` |
| Database | MongoDB Atlas (Mongoose), Atlas Vector Search |
| Auth | bcrypt, sessions/JWT, Google OAuth 2.0, role-based access |
| AI | LLM API for chat, triage and drafts; embeddings for retrieval |
| Files | Multer + Cloudinary |
| Real-time | Socket.io |
| Email | Resend or SendGrid |

## Run locally

### Prerequisites
- Node.js 20+
- npm
- MongoDB Atlas connection string (ask Ziang)

### 1. Configure environment variables

From the project root:

```bash
cp server/.env.example server/.env
Configure these variables in `server/.env`:

- `MONGODB_URI` — MongoDB Atlas connection string (configure locally)
- `JWT_SECRET` — authentication secret (configure locally)
- `DEMO_PASSWORD` — demo account password (configure locally)
- `LLM_API_KEY` — optional Gemini API key
- `EMBEDDING_API_KEY` — optional Voyage AI key

Never commit `.env` or expose API keys.

### 2. Install dependencies

From the project root:

```bash
cd server
npm install
cd ../client
npm install

### Authentication setup

Configure server/.env:

- MONGODB_URI: shared MongoDB Atlas connection string.
- JWT_SECRET: a random secret of at least 32 characters.
- DEMO_PASSWORD: development-only demo password.

### Demo accounts

| Role | Email |
|---|---|
| Customer | customer@relay.test |
| Agent | agent@relay.test |
| Admin | admin@relay.test |

### Authentication APIs

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/auth/register | Public |
| POST | /api/auth/login | Public |
| GET | /api/auth/me | Authenticated |
| GET | /api/users | Admin |
| POST | /api/users | Admin |
| PATCH | /api/users/:id | Admin |

Protected endpoints require a JWT Bearer token.
Tokens expire after one hour.

Swagger documentation: http://localhost:5000/docs

Google OAuth and admin analytics are pending.


## Project structure

```
relay-helpdesk/
├── client/                     React app
│   └── src/
│       ├── api/client.js       the only place that calls the backend
│       ├── components/         Layout, ProtectedRoute, shared UI
│       ├── context/            AuthContext (who is signed in)
│       ├── pages/              one folder per role: auth, customer, agent, admin
│       ├── constants.js        roles, statuses, navigation
│       ├── theme.js            colours and fonts
│       └── App.jsx             all routes
├── server/                     Express API
│   ├── server.js               entry point
│   └── src/
│       ├── config/             database + Swagger setup
│       ├── constants/          shared enums (roles, ticket statuses...)
│       ├── models/             Mongoose schemas (M)
│       ├── controllers/        request handlers (C)
│       ├── routes/             URL → controller mapping + Swagger docs
│       ├── middleware/         auth, validation, errors
│       ├── services/           LLM, email, uploads, SLA logic
│       ├── utils/              ApiError, asyncHandler, sendSuccess, pick
│       └── scripts/seed.js     demo users
├── CONTRIBUTING.md             team workflow and coding rules
└── README.md
```

## Team and ownership

| Member | Module | Pages |
|---|---|---|
| Akhil Garikipati | AI and knowledge base: ingestion, vector search, RAG chat, triage, draft replies | Get help, Knowledge base |
| Ziang Feng | Auth and admin: bcrypt, sessions/JWT, Google OAuth, role-based access, users, analytics, deployment | Sign in, Users and analytics |
| Mingzhi Guo | Tickets: ticket CRUD and status rules, file uploads, email notifications, ratings | My tickets, Ticket details |
| Aman Mallannagari | Agent and real-time: queue, ticket claiming, Socket.io live chat, canned replies, SLA rules | Ticket queue, Agent workspace |

## To complete before submission

- [ ] Features list and screenshots
- [ ] Full API documentation summary (link to `/docs` on the live site)
- [ ] External APIs used and why (LLM, embeddings, Cloudinary, email, Google OAuth)
- [ ] Deviations from requirements with justification (no payment gateway: not an e-commerce project, section 6.2)
- [ ] Live URL
- [ ] Remove the Example template module and all placeholders

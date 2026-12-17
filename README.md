# Relay AI Helpdesk

[**Open Relay**](https://relay-helpdesk-uu3v.onrender.com/) · [**Explore the API in Swagger**](https://relay-helpdesk-uu3v.onrender.com/docs) · [Deployment guide](DEPLOY.md)

INFO 6150 · Fall 2026 · Final project

Relay helps customers find answers in a company's help articles. If an answer falls short, the customer can hand the conversation to an agent without having to explain the issue again.

The first request after a period of inactivity can take up to a minute while the Render service wakes up.

## Features

### Customer support

- Ask a question in **Get help**. Relay streams the answer and links to the help articles it used.
- Choose **This solved it** to save a resolved ticket, or **Talk to a person** to send the conversation to the queue.
- Open **My tickets** to track the request and read public replies. Customers can also create tickets directly, attach images and rate a resolved ticket once.

### Agent workspace

- Filter the queue, claim an unassigned ticket and review its history. AI triage provides a category, priority, sentiment and summary for escalated conversations.
- Choose **Generate AI draft** to prepare an internal suggestion. The agent can edit the text before sending a public reply.
- Leave an internal note for colleagues, then resolve the ticket. Customers see public replies only.

### Administration

- Upload PDF, Markdown or text articles in **Knowledge base**. Check each document's processing status and test a question against the indexed articles.
- Use **Users and analytics** to search accounts, create agents, change roles and deactivate accounts.
- Select **Refresh** to update ticket totals, status counts, escalations, AI resolutions and SLA breaches.

**How to read the dashboard.** The AI resolution rate is the percentage of all tickets marked `resolvedByAI`, rounded to the nearest whole percent. An SLA breach is an open or in-progress ticket whose `slaDueAt` has passed. Resolving an overdue ticket removes it from that count. An escalated ticket can also be in progress, so adding all nine cards would double-count some tickets.

## Screenshots

[![Users and analytics with all nine ticket metrics, including SLA breaches](screenshots/analytics.webp)](screenshots/analytics.webp)

| [Sign in](screenshots/login.webp) | [Add an agent at 375 px](screenshots/mobile-view.webp) | [Analytics in Swagger](screenshots/swagger.webp) |
| --- | --- | --- |
| [![Relay sign-in form with empty email and password fields](screenshots/login.webp)](screenshots/login.webp) | [![Add support agent dialog in a 375-pixel viewport](screenshots/mobile-view.webp)](screenshots/mobile-view.webp) | [![Swagger showing the protected GET analytics endpoint and response codes](screenshots/swagger.webp)](screenshots/swagger.webp) |

## Tech stack

| Layer | Technologies |
| --- | --- |
| Web app | React 18, Vite, Material UI, React Router and Axios |
| Server | Node.js, Express, REST and Swagger UI |
| Data | MongoDB Atlas, Mongoose and Atlas Vector Search |
| Authentication | Email and password, bcrypt, JWTs and server-side role checks |
| Updates | Server-sent events for AI answers and Socket.IO for agent updates |

## Getting started

You need Node.js 20+ and the shared MongoDB Atlas connection string (ask Ziang).

```bash
# 1. Backend
cd server
cp .env.example .env # configure MONGODB_URI, JWT_SECRET and DEMO_PASSWORD
npm install
npm run seed                # creates the demo customer, agent and admin
npm run dev                 # http://localhost:5000/api  and  http://localhost:5000/docs

# 2. Frontend (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```


Open http://localhost:5173/login and sign in with your email and password.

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

## API summary

[Open the live Swagger UI](https://relay-helpdesk-uu3v.onrender.com/docs) for request bodies and response examples. Sign in with `POST /api/auth/login`, then paste the returned token into **Authorize**. Protected requests use a bearer token that expires after one hour.

Paths below are relative to `/api`. Replace `:id` and `:fileId` with the corresponding record IDs.

| Resource | Methods and paths | Access and purpose |
| --- | --- | --- |
| Health | `GET /health` | Public API and database status |
| Accounts | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Register or sign in publicly. A signed-in user can retrieve their profile. |
| Chat | `POST /chat` | Signed-in users receive a streamed answer and sources. |
| Chat outcomes | `POST /chat/escalate`, `POST /chat/resolve` | Customers request an agent or record an AI resolution. |
| Tickets | `GET /tickets`, `POST /tickets` | List tickets visible to the current user. Customers can create tickets. |
| Ticket details | `GET /tickets/:id`, `PATCH /tickets/:id`, `DELETE /tickets/:id` | Read or update a ticket subject to role and ownership rules. Admins can delete tickets. Customers can delete their own open, unclaimed tickets. |
| Attachments | `POST /tickets/:id/attachments`, `GET /tickets/:id/attachments/:fileId` | Upload or retrieve images on an accessible ticket. The upload limit is 5 MB. |
| Ratings | `POST /tickets/:id/rating` | Customers rate their own resolved tickets. |
| Queue | `GET /queue`, `POST /queue/:id/claim` | Agents and admins view the queue and claim tickets. |
| AI drafts | `POST /chat/tickets/:id/draft` | Assigned agents and admins generate an internal draft. |
| Replies | `POST /tickets/:id/replies` | Agents and admins send a public reply or save an internal note. |
| Knowledge base | `GET /kb/documents`, `POST /kb/documents`, `GET /kb/documents/:id`, `DELETE /kb/documents/:id` | Admins list, upload, inspect and remove articles. |
| User management | `GET /users`, `POST /users`, `PATCH /users/:id` | Admins search users, create agents and update account access. |
| Analytics | `GET /analytics` | Admins retrieve ticket counts, the AI resolution rate and current SLA breaches. |

## External APIs and services

| Service | Why Relay uses it |
| --- | --- |
| Google Gemini | Answers questions using retrieved help articles, summarizes and classifies escalations, and drafts replies for agents to review. |
| Voyage AI | Converts article passages and questions into vectors so search can match related wording. |
| MongoDB Atlas | Stores users, tickets, messages and help articles. Atlas Vector Search retrieves the passages used to answer questions. See the [index setup guide](server/docs/atlas-vector-search.md). |
| Cloudinary (optional) | Hosts ticket images. Relay stores images in MongoDB when Cloudinary is unconfigured. |
| Resend (optional) | Sends ticket email notifications when the API key and sender are configured. Otherwise Relay skips email delivery. |
| Render | Hosts the built React app, Express API, Swagger UI and Socket.IO on the same origin. |

## Deviations from the original plan

- **Payments.** Relay handles support requests without a checkout or purchase step, so the e-commerce payment gateway requirement in section 6.2 does not apply.
- **Google OAuth.** The team prioritized email and password sign-in with role-based access for all three roles. Google sign-in was deferred.
- **Live ticket updates.** The team prioritized Socket.IO updates for agents handling the queue. Customers refresh ticket details to see new replies. The AI chat streams answers separately.

## Project structure

```
relay-ai-helpdesk/
├── client/                     React app
│   └── src/
│       ├── api/client.js       shared HTTP client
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
├── screenshots/                sign-in, dashboard, mobile and API views
├── DEPLOY.md                   Render configuration and deployment checks
├── CONTRIBUTING.md             team workflow and coding rules
└── README.md
```

## Team and ownership

| Member | Contributions | Pages |
| --- | --- | --- |
| Akhil Garikipati | Knowledge-base ingestion, retrieval, chat, AI triage, reply drafts and deployment | Get help, Knowledge base |
| Ziang Feng | Authentication, role checks, user management, analytics and SLA breach counts | Sign in, Users and analytics |
| Mingzhi Guo | Ticket management, status rules, file uploads, email notifications and ratings | My tickets, Ticket details |
| Aman Mallannagari | Queue filters, ticket claiming, agent updates, public replies and internal notes | Ticket queue, Agent workspace |

See [CONTRIBUTING.md](CONTRIBUTING.md) for the team's development and review workflow.

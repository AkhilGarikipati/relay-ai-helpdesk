# How we work

Read this once before your first commit. It keeps four people's code looking like one project, and our Git history is graded (guidelines sections 8.2 and 8.3).

## 1. Git workflow

```
main     production-ready, merged from dev at milestones only (Akhil)
dev      integration branch, everything merges here through pull requests
feature/<name>, bugfix/<name>, enhancement/<name>   your work
```

Never push directly to `main` or `dev`.

**Starting a feature**

```bash
git checkout dev
git pull origin dev
git checkout -b feature/ticket-crud
```

**While working:** commit every time something small works, at least once a day.

```bash
git add .
git commit -m "feat(tickets): add create and list endpoints"
git push -u origin feature/ticket-crud
```

**Staying up to date** (do this daily, and before opening a pull request)

```bash
git checkout dev && git pull origin dev
git checkout feature/ticket-crud && git merge dev
```

**Finishing:** open a pull request into `dev`, fill in the template, and ask one teammate to review. The reviewer pulls the branch, runs it, and approves. Delete the branch after merging.

**Branch names:** one per feature, not per person: `feature/kb-ingestion`, `feature/google-oauth`, `feature/agent-queue`, `bugfix/claim-race-condition`, `enhancement/mobile-nav`.

## 2. Commit messages

Format: `type(scope): what changed`, in present tense.

| Type | Use for |
|---|---|
| `feat` | new functionality |
| `fix` | bug fix |
| `docs` | README, Swagger, comments |
| `style` | formatting only |
| `refactor` | code change with no behaviour change |
| `chore` | dependencies, config |

Good: `feat(queue): claim tickets atomically and return 409 if taken`
Bad: `update`, `final`, `changes`, `fixed stuff`

## 3. Backend rules

**Adding a module:** copy the Example template, then rename.

1. `src/models/YourThing.js`: Mongoose schema with validation (`required`, `maxlength`, `enum`).
2. `src/controllers/yourThing.controller.js`: handlers wrapped in `asyncHandler`.
3. `src/routes/yourThing.routes.js`: URLs, `requireAuth` / `requireRole`, and `@openapi` docs for every endpoint.
4. Mount it in `src/routes/index.js` by uncommenting **only your own line**.
5. Open http://localhost:5000/docs, click Authorize, enter a role, and try every endpoint.

**Rules every controller follows**

- Wrap handlers in `asyncHandler`. Without it, errors in async code hang the request.
- Never pass `req.body` straight to Mongoose. Use `pick(req.body, [allowed fields])` so nobody can set `role` or `assignedAgent` themselves.
- Take the user's id from `req.user.id`, never from the request body.
- Throw `ApiError` for expected problems: `throw new ApiError(404, 'Ticket not found')`.
- Respond with `sendSuccess(res, data, status, meta)`.
- Role checks go in the route file. Ownership checks ("is this the customer's own ticket?", "is this agent assigned?") go in the controller.
- Business logic that is reused or talks to another service goes in `src/services/`.

**Response format.** In a REST API the JSON response is the "view" of MVC, so every endpoint uses the same shape:

```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
{ "success": false, "error": { "message": "Validation failed", "details": [{ "field": "subject", "message": "Subject is required" }] } }
```

**Status codes**

| Code | When |
|---|---|
| 200 | read or update succeeded |
| 201 | created |
| 204 | deleted (no body) |
| 400 | invalid input or invalid id |
| 401 | not signed in |
| 403 | signed in but not allowed |
| 404 | doesn't exist |
| 409 | conflict: duplicate email, ticket already claimed |
| 500 | our bug (errorHandler logs it) |

**Shared schemas:** `User`, `Ticket`, `Message`, `KBDocument` and `KBChunk` are contracts between modules. Change a field only after posting in the group chat.

## 4. Frontend rules

- Call the backend only through `src/api/client.js`. It returns `{ success, data, meta }` and turns failures into an `Error` whose `message` you can show directly.
- Every page handles three states: loading, error (show `err.message` in an `Alert`), and empty (tell the user what to do next).
- Use Material UI components and the theme. No hard-coded colours.
- Anything the AI wrote (answers, drafted replies, citations, triage badges) uses the amber `ai` colour: `<Chip color="ai" />`. Everything else uses the default colours.
- Make it responsive with MUI breakpoints, e.g. `sx={{ p: { xs: 2, md: 4 } }}`. Check every page at 375px wide in the browser dev tools.
- Copy: sentence case, plain words, buttons say exactly what happens ("Claim ticket", not "Submit").
- Validate forms on the frontend AND rely on backend validation. The guidelines require both (7.3).

**Use the shared components.** Don't build your own versions of these. The full list with props is in [client/src/components/ui/README.md](client/src/components/ui/README.md), and you can see them all at http://localhost:5173/ui-kit while `npm run dev` is running.

- Page layout: `PageContainer` and `PageHeader` on every page
- Loading, error and empty: `useAsync` for API calls, then `LoadingState`, `ErrorState`, `EmptyState` (or `DataTable`, which handles all three)
- Lists of records: `DataTable` (a table on desktop, cards on phones)
- Tickets: `StatusChip`, `PriorityChip`, `RelativeTime`
- AI content: `AiChip` and `AiMessageBlock`, the only places amber is used
- Actions: `ConfirmDialog` before anything hard to undo, `useToast()` to confirm it worked
- Forms: `FormField` for text inputs, `FileDropzone` for uploads

## 5. Mock auth (temporary)

So nobody waits for login to be finished:

- **Backend:** with `USE_MOCK_AUTH=true`, `requireAuth` reads the `x-mock-role` header and sets `req.user = { id, role }` using the seeded demo users.
- **Frontend:** the sign-in page has "Continue as customer / agent / admin" buttons, and the top bar has a "Viewing as" switcher.
- **Swagger:** click Authorize and type a role.

**Ziang** replaces it on `feature/user-authentication`, keeping the same exported names (`requireAuth`, `requireRole`, `useAuth`, `req.user`) so nobody else changes code. After that, `USE_MOCK_AUTH` is removed and must never be on in production.

## 6. Secrets

- Real keys live only in `.env` files, which Git ignores. Share them privately, never in commits or screenshots.
- Added a new variable? Add it to `.env.example` with a fake value in the same pull request.
- Set a spending limit on every paid API (LLM, embeddings), as the guidelines advise.

## 7. Before you open a pull request

- [ ] It runs locally after merging the latest `dev`
- [ ] New endpoints are documented and tested in `/docs`
- [ ] Loading, error and empty states are handled
- [ ] Works at phone width
- [ ] No `console.log` debugging left behind, no secrets in the diff

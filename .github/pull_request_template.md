## What this PR does
<!-- One or two sentences. Link the GitHub issue if there is one. -->

## How to test it
<!-- e.g. "Open /docs, Authorize as agent, call POST /api/tickets/{id}/claim twice" -->

## Checklist
- [ ] Branch is up to date with `dev` and runs locally without errors
- [ ] New endpoints are documented in Swagger and tested from `/docs`
- [ ] Protected routes use `requireAuth` / `requireRole`
- [ ] Errors show a clear message in the UI
- [ ] Pages work on a phone-width screen (375px)
- [ ] No secrets, `.env`, or `node_modules` in the diff
- [ ] New env variables added to `.env.example`

## UI checklist (skip if this PR has no frontend changes)
- [ ] Uses the shared components from `client/src/components/ui` (see its README) instead of new one-offs
- [ ] Loading, error and empty states are handled (`useAsync` + `DataTable`, or `LoadingState` / `ErrorState` / `EmptyState`)
- [ ] Works at 375px wide and in dark mode (checked in the browser dev tools)
- [ ] Copy is sentence case, and buttons say exactly what happens ("Claim ticket", not "Submit")
- [ ] AI-written or AI-decided content uses the amber `ai` colour (`AiChip`, `AiMessageBlock`), and nothing else does

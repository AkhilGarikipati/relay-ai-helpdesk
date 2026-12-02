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

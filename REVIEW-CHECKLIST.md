# Review Checklist — ZAM AI Comic Builder

Do not mark work complete until the relevant checks pass.

## Basic Checks

- [ ] Diff is focused on the requested task; original architecture and features preserved.
- [ ] No unrelated files were rewritten or removed.
- [ ] No secrets, API keys, `.env` files, `data/`, or `uploads/` were exposed or committed.
- [ ] Protected actions (destructive DB ops, dependency upgrades, paid AI runs) were authorized.
- [ ] `pnpm exec tsc --noEmit`, `pnpm lint`, and `pnpm build` status verified and reported accurately.
- [ ] UI changes were checked in a browser on `http://localhost:3000`.

## Security & Data Boundaries

- [ ] Project/episode/shot/character API inputs validated at route boundaries.
- [ ] `assertProjectOwnership` / `x-user-id` ownership checks preserved on project-scoped routes.
- [ ] Uploaded files and media paths stay safely scoped under `UPLOAD_DIR`.

## AI Checks

- [ ] Missing AI provider keys degrade gracefully in UI without crashing non-AI workflows.
- [ ] External AI provider configs stay server-side or in user settings without leaking keys to logs.
- [ ] Prompt template edits preserve required variables/registry validation.

## Final Evidence

- Files changed
- Commands run and exact exit status
- Browser/UI journeys checked (and not checked)
- Error and fix log
- Next development milestone

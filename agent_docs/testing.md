# Testing & Verification — ZAM AI Comic Builder

## Required Before Completion

- [ ] `pnpm exec tsc --noEmit` passes (or exact errors documented).
- [ ] `pnpm lint` passes (or exact warnings/errors documented).
- [ ] `pnpm build` passes.
- [ ] Running local server (`http://localhost:3000`) verified in browser for core non-paid journeys.
- [ ] Evidence reported accurately (distinguishing Verified vs Not Yet Verified).

## Commands

- Typecheck: `pnpm exec tsc --noEmit`
- Lint: `pnpm lint`
- Build: `pnpm build`
- Dev server: `pnpm dev`

## Baseline Verification Scope (No Paid AI Required)

1. App startup & terminal logs (DB migrations, provider init, task worker startup).
2. Dashboard (`/` -> `/[locale]`) & navigation to Settings / Prompt Templates.
3. Project creation, listing, opening, and deletion.
4. Episode creation / management and navigation.
5. Script editor (manual edit & save without AI generation).
6. Character management (manual character creation/editing without AI image generation).
7. Storyboard screen (list/kanban views, shot inspection/creation/editing, version tabs).
8. Preview & Settings screens (rendering without crashing when no paid keys are configured).

# Tech Stack — ZAM AI Comic Builder

Last verified: 2026-12

## Stack

| Area | Choice | Notes |
|------|--------|-------|
| Framework | Next.js 16.1.6 (App Router) | `output: "standalone"`, `src/proxy.ts` for i18n + UID cookie |
| Frontend | React 19.2.3, Tailwind CSS 4, Base UI, Zustand 5 | Multi-locale (`zh`, `en`, `ja`, `ko`) via `next-intl` |
| Database | SQLite (`better-sqlite3`) + Drizzle ORM 0.45.1 | `drizzle/` migrations, WAL + foreign keys enabled |
| Task Queue | In-process SQLite-backed polling worker | Initialized via `src/instrumentation.ts` -> `bootstrap()` |
| AI Providers | Vercel AI SDK (`ai`), OpenAI, Google Gemini, Kling, Seedance, Veo, DashScope | Configured via Settings UI / env vars |
| Video Processing | FFmpeg (`fluent-ffmpeg`) | Subtitle burn-in, transitions (`xfade`), title/credits cards, BGM mixing |
| Package Manager | pnpm (v12 via Corepack) | Native build allowed for `better-sqlite3` |

## Commands

- Setup: `pnpm install`
- DB Push / Migrate: `pnpm drizzle-kit push`
- Dev: `pnpm dev`
- Typecheck: `pnpm exec tsc --noEmit`
- Lint: `pnpm lint`
- Build: `pnpm build`

## Important Patterns

- Client API wrapper: `src/lib/api-fetch.ts` injects `x-user-id` from browser fingerprint.
- Ownership guard: `src/lib/assert-project-ownership.ts` validates project ownership on API routes.
- Media storage: Local filesystem under `UPLOAD_DIR` (`./uploads`), served via `/api/uploads/[...path]`.

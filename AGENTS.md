# AGENTS.md — ZAM AI Comic Builder

## Project

- **What this is:** ZAM AI Comic Builder — an AI-driven comic/anime video generator built on the AIComicBuilder Next.js codebase (script import/generation → character extraction & 4-view turnarounds → shot breakdown → keyframe/reference frame generation → video prompts → video clips → FFmpeg assembly).
- **Who it is for:** Creators and developers producing multi-episode AI comic/animated shorts locally or self-hosted.

## Commands

- **Package manager:** `pnpm` (v12+ via `corepack`). Never switch to `npm` or `yarn` (repo uses `pnpm-lock.yaml` and `pnpm-workspace.yaml`).
- **Database schema push / migrate:** Ensure `./data` exists first (`New-Item -ItemType Directory -Force data` on Windows), then run `pnpm exec drizzle-kit push` (local SQLite at `DATABASE_URL`, default `file:./data/aicomic.db`). Note: `src/instrumentation.ts` also runs `runMigrations()` from `./drizzle` automatically on Node server startup.
- **Dev server:** `pnpm dev` (Next.js 16 on `http://localhost:3000`, default locale `/zh`, also `/en`, `/ja`, `/ko`).
- **Typecheck:** `pnpm exec tsc --noEmit`
- **Lint:** `pnpm lint`
- **Build:** `pnpm build` (produces standalone output; requires native `better-sqlite3` and ignores runtime DB at build time).

## Read first — when relevant

- Current progress & baseline log: `MEMORY.md`
- Code review & security checklist: `REVIEW-CHECKLIST.md`
- Product scope & principles: `agent_docs/project_brief.md`
- Stack, runtime, and AI provider details: `agent_docs/tech_stack.md`
- Testing & verification standards: `agent_docs/testing.md`
- Repo conventions & patterns: `agent_docs/code_patterns.md`
- Legacy storyboard task notes (upstream): `task_plan.md`

## Gotchas

- **Next.js 16 `src/proxy.ts`:** Request interception lives in `src/proxy.ts` (not `middleware.ts`), handling `next-intl` routing and setting the `ai_comic_uid` cookie.
- **User identity & ownership:** API routes read `x-user-id` (`src/lib/get-user-id.ts`) populated by client `apiFetch` (`src/lib/api-fetch.ts`) / browser fingerprint (`FingerprintProvider`) and checked via `assertProjectOwnership`. Do not drop ownership checks or `x-user-id` handling.
- **SQLite & `better-sqlite3`:** `better-sqlite3` is a native addon (`pnpm.onlyBuiltDependencies`) configured in `next.config.ts` (`serverExternalPackages: ["better-sqlite3"]`) and lazy-initialized via Proxy in `src/lib/db/index.ts`. WAL mode + `foreign_keys = ON` are enabled at runtime.
- **Background task worker:** `src/instrumentation.ts` runs `bootstrap()` once in Node runtime (`NEXT_RUNTIME === "nodejs"`), registering pipeline handlers and starting the in-process polling worker (`src/lib/task-queue/worker.ts`).
- **Dual generation modes:** Shots support both `keyframe` (first/last frame) and `reference` modes stored as versioned rows in `shot_assets` (`is_active = 1`). Never reintroduce legacy flat shot columns removed in migration `0051`.
- **FFmpeg & local media:** Video assembly (`src/lib/video/ffmpeg.ts`) shells out via `fluent-ffmpeg` and reads/writes under `UPLOAD_DIR` (`./uploads`), served via `/api/uploads/[...path]`.
- **Locale-prefixed routes:** All UI pages live under `src/app/[locale]/` (`zh`, `en`, `ja`, `ko`). Use `next-intl` navigation helpers and update all 4 `messages/*.json` files when adding UI copy.

## Protected areas

- **Never commit or expose secrets:** `.env`, `.env.local`, API keys (OpenAI, Gemini, Kling, Seedance, Veo, DashScope), SQLite DB files (`data*/`), or generated `uploads/` assets.
- **Never delete `data/` or `uploads/`** without explicit user approval.
- **Preserve original baseline:** Do not redesign UI, remove existing features, or upgrade dependencies without a justified reason and user confirmation.
- **Paid AI / external calls:** Never trigger paid AI generation endpoints or external sends during automated verification unless explicitly authorized by the user.

## AI features

- **Model can see:** Project scripts, outlines, character descriptions, shot prompts, prompt templates, and uploaded reference images sent to configured providers.
- **Never send:** Local `.env` secrets, unrelated project DB records, or private system paths.
- **AI can do:** Draft scripts/outlines, extract characters, split shots, generate character/frame images, generate video prompts and clips via user-configured providers (`OpenAI`, `Gemini`, `Kling`, `Seedance`, `Veo`, `DashScope`).
- **Needs approval:** Any paid AI generation test, destructive DB reset/migration, dependency upgrade, or major architectural change.
- **Fallback:** Local CRUD (projects, episodes, script editing, character creation, manual frame/asset upload, storyboard viewing, prompt template editing, settings UI) must work cleanly without AI API keys configured.

## Done means

Complete the requested behavior, run affected checks (`tsc --noEmit`, `pnpm lint`, `pnpm build` when applicable), and exercise the running app in the browser or via verified endpoints without triggering paid AI calls unless authorized.

Report **Changed**, **Checked** (actual commands/UI flows and outputs), **Not checked**, **Next decision**, and **Recovery** (rollback notes). Communicate with the user in **Roman Hindi** as requested.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# ZAM AI Comic Builder — System Architecture

> **Foundation & License:** Built on the upstream `AIComicBuilder` (`v0.2.3`) codebase under the [Apache License 2.0](../LICENSE). All existing architecture, workflows, routes, and schemas are preserved as the Phase 2–3 baseline.

---

## 1. High-Level Overview

ZAM AI Comic Builder is a full-stack **Next.js 16 (App Router)** application backed by **SQLite (`better-sqlite3` + Drizzle ORM)**, an in-process SQLite polling worker, multi-provider AI adapters (text, image, video, and external agent platforms), and **FFmpeg (`fluent-ffmpeg`)** for local video assembly and subtitle burn-in.

```text
+-------------------------------------------------------------------+
| Browser Client (React 19 + Tailwind v4 + Zustand + next-intl)     |
|  - FingerprintProvider (syncs ai_comic_uid cookie -> localStorage)|
|  - apiFetch() attaches x-user-id header on API requests           |
|  - Model configs (providers/keys) persisted in localStorage       |
+---------------------------------+---------------------------------+
                                  | HTTP / Streaming Text / Multipart
                                  v
+-------------------------------------------------------------------+
| Next.js 16 Server (src/proxy.ts + App Router + API Routes)        |
|  - src/proxy.ts: next-intl locale routing + ai_comic_uid cookie   |
|  - 47 API Route Handlers under src/app/api/**                     |
|  - Synchronous & Streaming AI Execution: /api/projects/[id]/generate
|  - Instrumentation Bootstrap (src/instrumentation.ts -> bootstrap)  |
+----+----------------------------+----------------------------+----+
     |                            |                            |
     v                            v                            v
+-------------------+   +--------------------+   +------------------+
| SQLite + Drizzle  |   | In-Process Worker  |   | AI Providers &   |
| data/aicomic.db   |   | task-queue/worker  |   | External Agents  |
| - 21 tables       |   | - 2000ms poll loop |   | - OpenAI / Gemini|
| - WAL + FK ON     |   | - 8 task handlers  |   | - Kling / Veo    |
| - 54 migrations   |   |   (legacy/async)   |   | - Seedance / Wan |
+-------------------+   +--------------------+   | - Bailian/Dify/  |
                                                 |   Coze           |
                                                 +--------+---------+
                                                          |
                                                          v
                                                 +------------------+
                                                 | Local Media &    |
                                                 | FFmpeg Engine    |
                                                 | ./uploads/**     |
                                                 | /api/uploads/... |
                                                 +------------------+
```

---

## 2. Technology Stack

| Layer | Technology | Source / Config |
|---|---|---|
| Framework | Next.js `16.1.6` (App Router, `output: "standalone"`, Turbopack) | `next.config.ts`, `package.json` |
| UI Runtime | React `19.2.3`, Tailwind CSS `v4`, `@base-ui/react`, `lucide-react`, `sonner` | `src/app/globals.css`, `components.json` |
| State Management | Zustand `5.0.11` (5 stores) + `localStorage` persistence for models | `src/stores/*.ts` |
| Internationalization | `next-intl` `4.8.3` (`zh` default, `en`, `ja`, `ko`) | `src/i18n/routing.ts`, `src/i18n/request.ts`, `messages/*.json` |
| Database | SQLite via `better-sqlite3` (`12.6.2`) + `drizzle-orm` (`0.45.1`) | `src/lib/db/index.ts`, `src/lib/db/schema.ts`, `drizzle.config.ts` |
| AI Text / Streaming | Vercel AI SDK (`ai` `6.0.116`, `@ai-sdk/openai`, `@ai-sdk/google`) + native SDKs | `src/lib/ai/ai-sdk.ts`, `src/lib/ai/providers/*.ts` |
| AI Image & Video | OpenAI, Gemini/Veo, Kling, Seedance (Volces & UCloud), DashScope/Wan | `src/lib/ai/providers/*.ts`, `src/lib/ai/provider-factory.ts` |
| External Agents | Alibaba Bailian, Dify, Coze workflow HTTP integrations | `src/lib/ai/agent-caller.ts` |
| Document Parsing | `mammoth` (DOCX), `unpdf` / `pdfjs-dist` (PDF), UTF-8 (TXT/MD) | `src/lib/import-utils.ts` |
| Video Processing | `fluent-ffmpeg` (`2.1.3`) + system `ffmpeg` / `ffprobe` | `src/lib/video/ffmpeg.ts` |
| Packaging / Export | `archiver` (`7.0.1`) for ZIP media downloads | `src/app/api/projects/[id]/download/route.ts` |

---

## 3. Startup & Runtime Lifecycle

1. **Request Interception (`src/proxy.ts`)**:
   - Next.js 16 uses `src/proxy.ts` (replacing `middleware.ts`) on matcher `["/((?!api|_next|_vercel|.*\\..*).*)"]`.
   - Delegates locale resolution to `next-intl/middleware` (`locales: ["zh", "en", "ja", "ko"]`, `defaultLocale: "zh"`).
   - Sets a non-HttpOnly `ai_comic_uid` cookie (32-char hex UUID, 1-year `maxAge`) if absent.
2. **Server Bootstrap (`src/instrumentation.ts` → `src/lib/bootstrap.ts`)**:
   - Executes once when `process.env.NEXT_RUNTIME === "nodejs"`.
   - Step 1: `runMigrations()` (`src/lib/db/index.ts`) ensures `__drizzle_migrations` exists; if schema tables already match the snapshot without history, baselines all `drizzle/*.sql` migrations; otherwise runs `drizzle-orm/better-sqlite3/migrator`.
   - Step 2: `initializeProviders()` (`src/lib/ai/setup.ts`) registers default server-side providers if `OPENAI_API_KEY`, `GEMINI_API_KEY`, or `SEEDANCE_API_KEY` env vars are set.
   - Step 3: `registerPipelineHandlers()` (`src/lib/pipeline/index.ts`) registers 8 background task handlers.
   - Step 4: `startWorker()` (`src/lib/task-queue/worker.ts`) starts a 2000ms sequential SQLite polling loop.

---

## 4. Identity, Ownership & Security Architecture

- **Client Identity (`src/components/fingerprint-provider.tsx`, `src/lib/fingerprint.ts`)**:
  - Reads `ai_comic_uid` cookie (or generates a browser fingerprint UUID) and stores it in `localStorage.getItem("ai_comic_uid")`.
  - Dashboard SSR (`src/app/[locale]/(dashboard)/page.tsx`) reads the `ai_comic_uid` cookie directly; API clients use `apiFetch()` (`src/lib/api-fetch.ts`) to inject the `x-user-id` header.
- **Server Ownership Enforcement (`src/lib/get-user-id.ts`, `src/lib/assert-project-ownership.ts`)**:
  - `getUserIdFromRequest()` reads `x-user-id` (defaults to `""`).
  - `assertProjectOwnership(request, projectId)` queries `projects` matching both `id` and `userId`.
  - **Architectural Caveat**: Because `x-user-id` is a client-supplied header backed by `localStorage`/cookie without cryptographic signing, identity is pseudonymous/device-scoped rather than authenticated. Several routes also have missing or incomplete ownership checks (detailed in `docs/DATABASE_MAP.md` and `docs/FEATURE_PARITY_MATRIX.md`).

---

## 5. Dual Execution Architecture (Sync/Stream vs. Async Queue)

A critical architectural finding from source analysis is the **split between active synchronous routes and dormant async worker handlers**:

1. **Active UI Path (`src/app/api/projects/[id]/generate/route.ts`)**:
   - Handles **24 explicit `action`s** synchronously or via `streamText` / `TransformStream` (`maxDuration = 300`).
   - Supports per-request `modelConfig` passed from the browser's `useModelStore` (`localStorage`), plus project-bound external Agents (`agent_bindings`).
2. **Background Worker Path (`src/lib/task-queue/*` + `src/lib/pipeline/*`)**:
   - `POST /api/projects/[id]/generate` only falls back to `enqueueTask()` if `action` does not match the 24 explicit handlers.
   - Because UI components call the explicit `action` names (`script_outline`, `script_generate`, `character_extract`, `single_character_image`, `shot_split`, `batch_frame_generate`, `batch_video_generate`, `video_assemble`, etc.), the 8 async handlers in `src/lib/pipeline/*.ts` are largely bypassed and have drifted from `generate/route.ts` (e.g., `pipeline/frame-generate.ts` supports costumes, color palettes, and shot-to-shot last-frame continuity; `pipeline/shot-split.ts` populates `scenes`; `pipeline/video-assemble.ts` generates title/credits cards and mixes BGM — none of which are active in `generate/route.ts`).

---

## 6. Frontend Routing & State Architecture

- **Top-level route groups under `src/app/[locale]/`**:
  - `/(dashboard)` — Project list & creation/deletion.
  - `/settings` and `/settings/prompts` — Global provider/agent/default-model settings and 3-pane prompt template editor.
  - `/project/[id]` — Project shell with header bar, `/episodes`, `/import`, `/characters`, `/prompts` (toggle-only legacy page), plus legacy redirects (`/script`, `/storyboard`, `/preview` → `/episodes`).
  - `/project/[id]/episodes/[episodeId]` — Episode workbench with left `ProjectNav` sidebar (`w-60` on desktop, bottom bar on mobile) for `script`, `characters`, `storyboard`, and `preview`.
- **Zustand Stores (`src/stores/`)**:
  - `project-store.ts`: Active project/episode payload, shots, `shot_assets` selectors, debounced script/idea helpers.
  - `episode-store.ts`: Episode list CRUD.
  - `model-store.ts`: Persisted (`localStorage` `"model-store"`) provider credentials, protocol types, enabled model lists, and default model selections.
  - `agent-store.ts`: External agent definitions and per-project category bindings.
  - `prompt-template-store.ts`: Registry cache, slot/advanced edit state, dirty tracking, and server override sync.

---

## 7. Storage & Media Serving

- **Database**: `./data/aicomic.db` (configurable via `DATABASE_URL`). Note: `drizzle-kit push` requires `./data` to exist beforehand, whereas runtime `src/lib/db/index.ts` creates parent directories automatically.
- **Uploads & Generated Assets**: Stored on disk under `UPLOAD_DIR` (`./uploads`), organized into versioned subdirectories (`uploads/{projectId}/...`, `characters/`, `frames/`, `images/`, `videos/`, `assembled/`).
- **Serving**: `GET /api/uploads/[...path]` resolves files inside `UPLOAD_DIR` and serves `.png`, `.jpg`, `.jpeg`, `.webp`, `.mp4`, and `.webm`.
- **Path Normalization**: `uploadUrl()` (`src/lib/utils/upload-url.ts`) converts OS file paths into `/api/uploads/...` URLs.

---

## 8. Key Architectural Risks & Constraints

1. **Production SQLite Connection Leak (`src/lib/db/index.ts:36-53`)**: `globalForDb.sqlite` and `globalForDb.drizzleDb` caching is gated behind `NODE_ENV !== "production"`, causing production builds (`next start`) to open uncached DB handles on every access.
2. **Broken Shot Upload Route (`src/app/api/projects/[id]/shots/[shotId]/upload/route.ts`)**: Still writes to legacy columns (`firstFrame`, `lastFrame`, `sceneRefFrame`) dropped in migration `0051`.
3. **Sync vs. Async Code Duplication**: Feature additions made in `src/lib/pipeline/*` (scenes, costumes, continuity, quality checks, title/credits/BGM) are disconnected from `generate/route.ts`.
4. **Long-Running Sync HTTP Calls**: Batch image/video generation and FFmpeg assembly execute inside 300s HTTP requests instead of the background `tasks` queue, risking browser/proxy timeouts on large episodes.
5. **No `Range` Support on `/api/uploads/[...path]`**: Reads entire video files into memory with `fs.readFileSync`, breaking HTML5 video scrubbing/seeking on larger clips.

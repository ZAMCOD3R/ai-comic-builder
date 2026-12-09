# Phase 5 — Quality Assurance Report

**Project:** ZAM AI Comic Builder (`d:\Project_Comi`)  
**Date:** 2026-12-07  
**Scope:** End-to-end stabilization, security hardening, performance optimization, production build verification, mocked AI pipeline verification, FFmpeg video assembly/streaming QA, and live browser inspection (without calling external paid AI APIs or upgrading dependencies).

---

## 1. Executive Summary

| Verification Gate | Command / Target | Outcome | Notes |
|---|---|---|---|
| TypeScript Check | `pnpm exec tsc --noEmit` | PASS (exit `0`) | Zero compiler errors after all Phase 5 edits |
| ESLint Repo Check | `pnpm lint` | PASS (exit `0`) | `0` errors (down from `5` pre-existing errors); `71` non-blocking warnings |
| Production Build (Windows) | `$env:DISABLE_STANDALONE='1'; pnpm build` | PASS (exit `0`) | Compiled in `70s`, `11/11` static/dynamic pages generated cleanly |
| Production Start & Bootstrap | `$env:DISABLE_STANDALONE='1'; pnpm start` | PASS (`2.0s` ready) | Migrations run, 14 SQLite indexes ensured, background `TaskWorker` started |
| Automated QA Suite (`node --test`) | `phase5_qa_suite.mjs` (`4` suites) | PASS (`11/11`) | `0` failures, `0` skipped (`14.37s` total runtime) |
| FFmpeg / FFprobe Video Assembly | Async `video_assemble` + BGM + SRT burn | PASS | Output `duration=3.02s`, `58541B`, codecs `h264/aac`, `206` Range + ZIP verified |
| Live Browser QA (`1280x800` & `390x844`) | `http://localhost:3000/en` | PASS | `0` console errors, `0` hydration warnings, Project→Episode→Script Save/Reload/Delete verified |
| Live Paid AI API Calls | — | NOT RUN (by policy) | Mock local OpenAI/Seedance HTTP server used per `AGENTS.md` |

---

## 2. Prior-Phase Inventory & Evidence Status

| Area | Status | Notes |
|---|---|---|
| Dashboard, Project CRUD, Locale Routing (`/zh`, `/en`, `/ja`, `/ko`) | **Verified working** | Hydration & nested-button HTML issue in `src/components/project-card.tsx` resolved |
| Episodes, Screenplay Editing, Outline, Auto-Split | **Verified working** | Verified via API + browser Save/Reload persistence on `__Phase5_Browser_QA__` |
| Character Studio, Costumes, Uploads, Mood Board & Scenes | **Verified working** | Validated MIME/size/path traversal checks; mood board & scenes APIs operational |
| Storyboard Engine, `ShotDrawer`, `VersionCompare`, Continuity Check | **Verified working** | Shot metadata updates, `shot_assets` versioning/restore, strict continuity status |
| AI Generation Pipelines (Image/Video/Batch/Capabilities) | **Verified working (mocked)** | Sequential keyframes, model-capability enforcement, bounded batch concurrency (`3`) |
| Prompt Templates, Slots, Presets, Version Restore | **Verified working** | `useProjectPrompts` DB gate fixed in `src/lib/ai/prompts/resolver.ts`; preset ownership hardened |
| Final Video Export (`assembly-service.ts`), SRT, BGM, Range Streaming, ZIP | **Verified working** | Async task queue export verified end-to-end with FFprobe & HTTP `206`/`416` |
| Real Paid Provider Calls (`OpenAI`, `Gemini`, `Kling`, `Veo`, `Wan`, `Seedance`) | **Implemented, live calls unverified** | Adapter contracts tested via local HTTP mock server; real-key smoke left for operator |

> Note: `docs/PHASE_4D_IMPLEMENTATION.md` remained absent from `docs/`, so Phase 4D functionality was re-verified directly in automated E2E tests and unit checks alongside Phase 4A/4B/4C/4E.

---

## 3. Defects Fixed During Phase 5

1. **Missing Authorization on Agent Bindings (`src/app/api/projects/[id]/agent-bindings/route.ts`)**
   - Added `assertProjectOwnership` to both `GET` and `PUT` and verified the bound `agentId` belongs to the requesting `userId`.
2. **Plaintext Agent API Key Exposure (`src/app/api/agents/route.ts`, `src/app/api/agents/[id]/route.ts`, `src/components/settings/agent-section.tsx`, `src/lib/mask-secret.ts`)**
   - Masked returned `apiKey` values via `sanitizeAgentRow` / `maskApiKey`, required non-empty `userId` (`401`), and updated `PATCH` + Settings form so blank `apiKey` edits preserve the existing database secret instead of overwriting it.
3. **Cross-Project Preset Apply Bypass (`src/app/api/prompt-presets/[presetId]/apply/route.ts`)**
   - Added `401` empty-`userId` guard, validated `scope` (`global | project`), and enforced `assertProjectOwnership` when `scope === "project"`.
4. **Empty `userId` Bypass Across Project & Prompt Routes**
   - Enforced explicit `401` checks on `/api/projects`, `/api/prompt-presets`, `/api/prompt-presets/[presetId]`, `/api/prompt-templates`, `/api/prompt-templates/[promptKey]`, `.../versions`, `.../restore`, `/api/projects/[id]/prompt-templates`, and `/api/projects/[id]/prompt-templates/[promptKey]`.
5. **SSRF & Hang Risk in Model Discovery (`src/app/api/models/list/route.ts`)**
   - Enforced `http:`/`https:` scheme validation, blocked cloud metadata/invalid hosts (`169.254.*`, `metadata.google.internal`, `metadata`, `100.100.100.200`, `0.0.0.0`, `*.internal`), added `AbortSignal.timeout(10_000)`, and fixed ESLint `prefer-const`.
6. **Broken `useProjectPrompts` Toggle (`src/lib/ai/prompts/resolver.ts`)**
   - Added `shouldUseProjectOverrides(projectId)` so project-level prompt/slot overrides only apply when `projects.useProjectPrompts === 1`.
7. **Zero SQLite Indexes & Shot Dialogue N+1 (`src/lib/db/index.ts`, `episodes/[episodeId]/route.ts`, `shots/route.ts`)**
   - Added `ensurePerformanceIndexes` (14 indexes on hot tables/foreign keys) and batched `dialogues` reads with `inArray`.
8. **Dashboard Card Hydration & Invalid Nested HTML (`src/components/project-card.tsx`)**
   - Moved `Edit` and `Delete` `<button>` elements outside `<Link>` and added `timeZone: "UTC"` to `toLocaleDateString` to eliminate SSR/CSR date mismatch warnings.
9. **5 Pre-existing ESLint Errors & Windows Build Packaging Ergonomics (`next.config.ts`, `upload-script/route.ts`, `prompts/registry.ts`, `characters-inline-panel.tsx`, `shot-card.tsx`)**
   - Replaced `setState`-in-`useEffect` with lazy state initialization / derived expansion, converted immutable `let` bindings to `const`, and added `DISABLE_STANDALONE=1` toggle in `next.config.ts` so Windows builds succeed without elevated symlink permissions while keeping `output: "standalone"` intact for Docker/Linux.

---

## 4. Test Execution Results

### 4.1 Static Checks & Production Build
- `pnpm exec tsc --noEmit`: exit `0`
- `pnpm lint`: exit `0` (`0` errors, `71` warnings)
- `$env:DISABLE_STANDALONE='1'; pnpm build`: exit `0` (`70s` compile, `11/11` pages generated)

### 4.2 Automated QA Suite (`phase5_qa_suite.mjs`, `node --test`)
- **Suite 1 — Unit Tests (`4/4` PASS):**
  - `upload-validation`: image/audio MIME + 10MB/50MB bounds + `isSafeUploadPath`
  - `mask-secret`: `maskApiKey` + `sanitizeAgentRow` redaction
  - `video-quality-check`, `continuity-check`, `model-limits`: raw `.mp4` skip (`could_not_run`), non-JSON resilience, model capability limits
  - `prompts/resolver`: verified `useProjectPrompts = 0` ignores project override and `useProjectPrompts = 1` applies full & slot overrides
- **Suite 2 — Database & Performance (`2/2` PASS):**
  - Verified all `14` `idx_*` indexes in `sqlite_master` + `EXPLAIN QUERY PLAN` using `SEARCH ... USING INDEX`
  - Synthetic 5,000-row benchmark (`200` queries): `77.38ms` unindexed vs `29.84ms` indexed (`2.59x` speedup)
- **Suite 3 — Security & Isolation (`3/3` PASS):**
  - Verified `401` on missing `x-user-id`, cross-user `404` on projects/agent-bindings/presets, cross-user agent binding blocked (`404`), agent `apiKey` masked + preserved on blank `PATCH`
  - Blocked `file:///etc/passwd`, `http://169.254.169.254/latest/meta-data`, `http://metadata.google.internal`, `http://100.100.100.200/latest/meta-data`, `http://0.0.0.0:3000` (`400`), while allowing local mock OpenAI `/v1/models` (`200`)
  - Blocked `/api/uploads` traversal probes (`..%2F..%2Fpackage.json`, `%2e%2e/data/aicomic.db`)
- **Suite 4 — End-to-End Pipeline, Video Export & Locale HTML (`2/2` PASS):**
  - Created ephemeral project & episode, saved screenplay, uploaded character PNG + rejected invalid `.svg` (`400`), created 2 shots with dialogue, generated prompts/frames via mock AI, regenerated v2 & restored v1 active asset, generated playable shot videos, uploaded synthetic WAV BGM, executed async queued `video_assemble` with subtitles + title card -> `ffprobe` verified `3.02s`, `58541B`, `h264/aac` -> verified `HEAD` (`200`), `Range: bytes=0-1023` (`206`), `Range: bytes=99999999-` (`416`), ZIP export (`PK` archive), and cascading `DELETE` (`204`) with `0` orphan rows
  - Verified HTTP `200` HTML on `/zh`, `/en`, `/ja`, `/ko`, `/en/settings`, `/en/settings/prompts` and confirmed zero nested `<button>` inside project card `<Link>`

### 4.3 Live Browser QA (`http://localhost:3000/en`)
- Tested `/en`, `/en/settings`, `/en/settings/prompts`, `Spidey` (`episodes`, `script`, `characters`, `storyboard`), and temporary `__Phase5_Browser_QA__` (`create` -> `New Episode` -> edit script/outline/idea -> `Save` -> `Reload` persistence -> `Delete`).
- Observed `0` browser console errors and `0` React hydration errors across all tested pages.

---

## 5. Known Non-Blocking Issues (P3/P4 UI Polish Backlog)

Observed during live browser inspection and deferred to preserve the existing UI baseline during Phase 5:
1. `/en/settings/prompts`: Right-side editor/`Save` button and preview pane clip horizontally inside an ~820px layout at `1280x800`.
2. Upstream nested interactive elements remain on `/en/settings` (provider card `<button>` containing nested `<button>`) and `/en/project/[id]/episodes` (episode `<Link>` wrapping nested `<button>`s).
3. Project card `Edit Project` / `Delete` action buttons remain hover-hidden (`opacity-0`) on touchscreens (`390x844`).
4. Minor UI copy items: `"1 episodes"` pluralization, unparsed markdown `**...**` in episode card preview text, `"Episodes *"` input label inside `New Episode` dialog, and Chinese default prompt copy displayed under `/en` in `/en/settings/prompts`.

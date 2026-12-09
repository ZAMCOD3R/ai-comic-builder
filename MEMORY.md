# Memory — ZAM AI Comic Builder

## Current State

- Current task: Phase 6D + 6E — Complete AI Comic Book Generation, Interactive Editor, Cover Studio & Export Engine
- Current phase: Phases 6A–6E complete and verified (Theory -> Story -> Characters -> Comic Planning -> Panel Art -> Interactive Editor -> Cover Studio -> PDF/ZIP Export)
- Next step: Configure live provider API keys in Settings when ready to run real cloud generations, or test export downloads interactively
- Blocked by: Live paid AI provider smoke tests require explicit user approval; Windows standalone symlink packaging requires Developer Mode or `DISABLE_STANDALONE=1`

## Decisions

- [2026-12-07] Completed Phase 4A (`Project → Episode → Script Editing → Save → Reload`) and verified in browser + `tsc` + `build`.
- [2026-12-07] Completed Phase 4B (Character & Environment Studio) preserving original layout & DB schema:
  - Added manual Character CRUD (`POST /characters`, `CreateCharacterDialog`), cross-episode character linking/unlinking (`episodes/[episodeId]/characters`), and `CharacterCostumesDialog` (`PATCH/DELETE/upload` on costumes).
  - Added `src/lib/upload-validation.ts` (10MB + PNG/JPG/WebP validation) and hardened `/api/uploads/[...path]` traversal check.
  - Fixed `PATCH /episodes/[episodeId]` dropping `colorPalette`/`bgmUrl`, fixed `guest` character `episodeId`/`linkedEpisodeIds` resolution, fixed `single_character_image` ownership check & `handleSingleFrameGenerate` `referenceLabels` + costume/visualHint descriptions.
  - Integrated `ProjectMoodBoardPanel` and `EpisodeScenesPanel` into existing Character Studio pages.
- [2026-12-07] Completed Phase 4C (Cinematic AI Storyboard Engine) preserving original UI & `shot_assets` architecture:
  - Hardened `handleShotSplitStream` (`episodes.projectId` check, empty script 400 guard, `colorPalette` prompt injection, `scenes` row persistence + `shots.sceneId`, duration clamping, case-insensitive dialogue matching, safe rollback on invalid/empty LLM parse).
  - Added manual shot creation (`POST /api/projects/[id]/shots`), validated `PATCH /shots/[shotId]` (`sceneId`, duration/sequence bounds, `dialogues`), and migrated `POST /shots/[shotId]/upload` from dropped columns to `validateImageUpload` + `shot_assets` versioning.
  - Upgraded `continuity-check` (`passed | failed | could_not_run`) with `episodeId`/`versionId` scoping, wired real per-version fetch + `uploadUrl()` in `VersionCompare`, fixed `ShotDrawer` frame prompt save (`/assets`) + metadata/upload/history/dialogue controls, fixed `storyboard/page.tsx` hook ordering, `scenes` headers, and EN/ZH/JA/KO i18n keys.
- [2026-12-07] Completed Phase 4E final video production without paid AI calls:
  - Unified synchronous and queued exports through `src/lib/video/assembly-service.ts`; exact episode/version/mode selection, explicit incomplete-shot errors, unique outputs, and update-after-probe failure safety.
  - Reworked FFmpeg normalization/transitions/SRT/title/credits/audio mixing and added Range-capable upload streaming plus BGM upload/remove.
  - Verified one clip, hard cuts, all six crossfade types, mixed dimensions/FPS, missing middle shot, keyframe/reference isolation, timeline subtitles, source-audio+BGM preservation, portrait/square outputs, title/credits, failure preservation, ownership/path rejection, ZIP, browser refresh/playback, and MP4/SRT downloads.
- [2026-12-07] Completed Phase 6D + 6E (AI Comic Book Generation, Interactive Editor, Cover Studio & Export Engine) preserving existing Storyboard/Video and Theory Studio workflows:
  - Applied additive migration `0055_add_comic_studio.sql` adding 7 `comic_*` tables (`comic_issues`, `comic_pages`, `comic_panels`, `comic_panel_assets`, `comic_text_objects`, `comic_covers`, `comic_export_jobs`) and 7 `idx_comic_*` indexes.
  - Built `src/lib/comic/*` (`types.ts`, `layouts.ts`, `svg-renderer.ts`, `planner.ts`, `panel-generator.ts`, `pdf-writer.ts`, `exporter.ts`): 10 non-destructive LTR/RTL panel layout templates, character-reference-conditioned panel & cover art generation with FFprobe visual QC, version history, pure TS PDF 1.4 writer (`150 DPI` page points), and headless Edge/Chromium SVG-to-PNG + ZIP exporter with FFmpeg fallback.
  - Built 11 Comic Studio REST route files under `src/app/api/projects/[id]/comics/**` + PDF/ZIP static MIME support in `uploads/[...path]/route.ts`.
  - Built Comic Issues Hub (`/comics`) and 4-tab Interactive Comic Studio (`/comics/[issueId]`) with Page Planner/Approval, live SVG canvas, bubble drag + Undo/Redo (`Ctrl+Z`), 3-mode inspector, Cover Studio, and Export Center; wired Step 4 navigation in `TheoryNav` & `CharacterStudio`.
  - Verified with `tsc --noEmit` (`0`), `pnpm lint` (`0` errors), `DISABLE_STANDALONE=1 pnpm build` (`0`), automated `phase6de_test_suite.mjs` (`2/2` pass with `pdfjs-dist` multi-page PDF verification & ZIP archive inspection against mocked OpenAI daemon), and live Chromium browser QA (`0` console/hydration errors, full persistence & `Spidey` regression check).
- [2026-12-07] Completed Phase 5 stabilization, security hardening, performance optimization & QA:
  - Security fixes: added `assertProjectOwnership` + agent ownership verification on `projects/[id]/agent-bindings`; added API key masking (`src/lib/mask-secret.ts`) + blank-key preservation on `/api/agents*` & `agent-section.tsx`; added project ownership check to `prompt-presets/[presetId]/apply`; enforced `401` on empty `userId` across project/prompt endpoints; added SSRF metadata host + scheme + 10s timeout guard on `models/list`.
  - Performance fixes: added `ensurePerformanceIndexes` (14 `idx_*` SQLite indexes) in `src/lib/db/index.ts`, batched `dialogues` via `inArray` in `episodes/[episodeId]` and `shots` routes, and gated project prompt overrides with `projects.useProjectPrompts === 1` in `src/lib/ai/prompts/resolver.ts`.
  - Stability & build fixes: eliminated `/en` hydration/nested-button warning in `src/components/project-card.tsx`, fixed all 5 pre-existing ESLint errors (`0` errors repo-wide), and added `DISABLE_STANDALONE=1` toggle in `next.config.ts` for Windows local production builds (`pnpm build` & `pnpm start`).
  - Wrote 5 Phase 5 deliverables: `PHASE_5_QA_REPORT.md`, `SECURITY_AUDIT.md`, `PERFORMANCE_REPORT.md`, `DEPLOYMENT_GUIDE.md`, and `RELEASE_CHECKLIST.md`.

## AI / Tooling Decisions

- [2026-12-07] Phase 4B, 4C, and 4E checks were verified without paid AI API calls. Phase 4E used local FFmpeg fixtures and live browser QA.

## Known Issues

- `/en` dashboard hydration mismatch warning and all 5 pre-existing ESLint errors are resolved (`tsc --noEmit` exit `0`, `pnpm lint` `0` errors / `71` warnings).
- `pnpm audit` reports `215` advisories (`7` critical, `89` high, `105` moderate, `14` low), notably `next@16.1.6` (`>=16.4.1` patched), left untouched per no-auto-upgrade policy.
- `x-user-id` / `ai_comic_uid` identity model is client-asserted (suitable only for localhost/trusted LAN until signed session auth is added).
- Windows `pnpm build` without `DISABLE_STANDALONE=1` still requires Developer Mode or an elevated shell for standalone symlinks; setting `DISABLE_STANDALONE=1` builds and runs `pnpm start` cleanly on Windows.
- Minor non-blocking UI polish items remain in backlog (see `docs/PHASE_5_QA_REPORT.md` Section 5).
- Live paid-provider generation remains unverified by design.

## Completed

- [x] Phase 2: Environment setup, Vibe Coding integration, DB init, FFmpeg check, baseline QA
- [x] Phase 3: Reverse engineering & 7 blueprint docs under `docs/`
- [x] Phase 4A: Core flow (`Project → Edit Project → Episode → Script Edit/Save/Reload → Continue Editing`)
- [x] Phase 4B: Character Studio, Costumes, Master Ref History, Cross-Episode Reuse, Upload Security, Mood Board & Scenes
- [x] Phase 4C: Storyboard Engine (`handleShotSplitStream` scenes/version safety, Manual Shot CRUD, `ShotDrawer`, `shot_assets` uploads, `VersionCompare`, Continuity Check, EN i18n)
- [x] Phase 4E: Final Video Production, Assembly & Export (shared service, queue, FFmpeg normalization/transitions/subtitles/audio/cards, preview/download/ZIP QA)
- [x] Phase 5: Complete QA, Security Hardening, Performance Optimization & Production Readiness (`docs/PHASE_5_QA_REPORT.md`, `SECURITY_AUDIT.md`, `PERFORMANCE_REPORT.md`, `DEPLOYMENT_GUIDE.md`, `RELEASE_CHECKLIST.md`)
- [x] Phase 6A + 6B + 6C: Theory-to-Comic Pro Foundation (Architecture, Theory & Story Engine, Character Bible, Sheet Studio & Approval Gate)
- [x] Phase 6D + 6E: Complete AI Comic Book Generation, Interactive Canvas Editor, Cover Studio & PDF/PNG/JPG/ZIP Export Engine (`docs/PHASE_6DE_FINAL_REPORT.md`, `docs/COMIC_TEST_REPORT.md`)

- [x] **Master Upgrade (Triple-AI Visual Storybook & PDF Studio):** Added `src/lib/ai/orchestrator.ts` (Gemini + Groq + OpenAI server `.env.local` integration with failover & `/api/ai/status`), strict 3-language UI + AI pipeline (`en`, `te`, `hi-Latn` with `/zh`, `/ja`, `/ko` redirects), `0056_add_visual_storybook.sql` (`world_bibles`, `storybook_documents`, `storybook_chapters`, `storybook_blocks`), Creative Suggestions studio, white-paper `html-renderer.ts` + `pdf-exporter.ts` (A4/Letter Chromium PDFs), hero **Create Your Comic** wizard, Advanced/Legacy Settings cleanup, and Docker packaging (`Dockerfile`, `docker-compose.yml`). Verified via `tsc --noEmit`, `pnpm lint`, clean `.next` `pnpm build`, live Groq/Gemini 3-language E2E PDF suite (`en` 9p, `te` 7p, `hi-Latn` 7p), visual PNG comparison, and live Chromium QA (`0` console errors, `0` HTTP 404s). See `docs/FINAL_IMPLEMENTATION_REPORT.md`.

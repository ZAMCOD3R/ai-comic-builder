# ZAM AI Comic Builder — Phase 4A Implementation Report

**Milestone:** `Project → Episode → Script Editing → Save → Reload`  
**Status:** Complete & Verified (do not move to Phase 4B without user approval)

---

## 1. Features Implemented or Repaired

1. **Edit Project Information (`EditProjectDialog`):**
   - Added a reusable `EditProjectDialog` modal supporting `title`, `idea`, and `worldSetting` updates via `PATCH /api/projects/[id]`, with loading state, error toast feedback, `useProjectStore.updateProjectInfo` sync, and `router.refresh()`.
   - Wired Edit triggers onto both Dashboard `ProjectCard` (hover pencil icon beside Delete) and the `ProjectLayout` header (pencil icon beside the project title, fetching the latest project record when opened from an episode sub-route so episode `idea` never overwrites project `idea`).
2. **Manual Script Editing & Reliable Persistence (`ScriptEditor`):**
   - Fixed the empty-script bug where `ScriptEditor` rendered a non-editable `<div>` whenever `project.script` was empty; it now always renders an editable `<Textarea>`.
   - Added an explicit `Save` button with live status indicator (`saving` / `saved` / `error`) alongside existing 1.5s debounced auto-save and `onBlur` save.
   - Hardened `persistPayload` to snapshot `{ projectId, episodeId, idea, script, outline }`, handle concurrent in-flight edits safely via `pendingResaveRef`, warn via `beforeunload` on unsaved pending changes, and show `toast.error` on save failures instead of failing silently.
3. **Project & Episode Store Loading, Race Guards & Error States:**
   - Added `error`, `loadedKey`, `activeFetchSeq`, `updateOutline`, and `updateProjectInfo` to `useProjectStore`. Switching between projects or episodes now triggers clean loading states and prevents stale/out-of-order responses from flashing wrong episode data.
   - Eliminated redundant project/episode fetch race in `ProjectLayout` by passing `useParams().episodeId` into `fetchProject(id, episodeId)` and guarding `EpisodeLayout` with `loadedKey`.
   - Added `error` state and `try/catch` handling in `useEpisodeStore`, `EpisodesPage` (`handleCreate`, `handleEdit`, `handleDelete`, and load-error Retry UI), `CreateProjectDialog`, and `ProjectCard.handleDelete`.
4. **Locale Preservation & UI Copy Fixes:**
   - Updated `DashboardLayout` (`getLocale()`) and `SettingsPage` (`useLocale()`) links from unprefixed `/`, `/settings`, `/settings/prompts` to locale-prefixed paths so navigating in `/en` (or `/ja`, `/ko`) no longer drops back to `/zh`.
   - Replaced hardcoded `"项目提示词"` in `ProjectLayout` with `t("promptTemplates")` and added missing i18n keys (`common.saved`, `common.saveFailed`, `common.createFailed`, `common.loadFailed`, `dashboard.editProject`, `project.worldSetting`, `project.worldSettingPlaceholder`, `project.generatingOutlineFirst`) across all 4 `messages/{en,zh,ja,ko}.json` files.
5. **Production SQLite Connection Caching (`src/lib/db/index.ts`):**
   - Removed the `NODE_ENV !== "production"` guard around `globalForDb.sqlite` and `globalForDb.drizzleDb` so production builds reuse the SQLite connection instead of leaking file handles.

---

## 2. Files Modified / Created

- **Created:** `src/components/edit-project-dialog.tsx`
- **Created:** `docs/PHASE_4A_IMPLEMENTATION.md`
- **Modified:**
  - `src/lib/db/index.ts`
  - `src/stores/project-store.ts`
  - `src/stores/episode-store.ts`
  - `src/components/create-project-dialog.tsx`
  - `src/components/project-card.tsx`
  - `src/components/editor/script-editor.tsx`
  - `src/app/[locale]/(dashboard)/page.tsx`
  - `src/app/[locale]/(dashboard)/layout.tsx`
  - `src/app/[locale]/settings/page.tsx`
  - `src/app/[locale]/project/[id]/layout.tsx`
  - `src/app/[locale]/project/[id]/episodes/[episodeId]/layout.tsx`
  - `src/app/[locale]/project/[id]/episodes/page.tsx`
  - `messages/en.json`, `messages/zh.json`, `messages/ja.json`, `messages/ko.json`
  - `MEMORY.md`

---

## 3. Tests Performed & Results

### Static & Build Checks
| Command | Scope | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | Full TypeScript project | **PASS** (`TSC_EXIT=0`, 0 errors) |
| `pnpm exec eslint <13 changed files>` | All modified/new TS/TSX files | **PASS** (`CHANGED_LINT_EXIT=0`, 0 errors; 1 pre-existing unused `'Bot'` warning in `settings/page.tsx`) |
| `pnpm build` | Full Next.js 16 production build | **PASS** (`BUILD_EXIT=0`) |
| `pnpm lint` | Full repository lint | **FAIL (pre-existing)** (`LINT_EXIT=1`: 98 pre-existing upstream issues — 18 errors, 80 warnings; 0 new errors) |

### End-to-End Browser QA (`http://localhost:3000/en`, No Paid AI Calls)
1. **Locale & Navigation:** `/en` → `/en/settings` → `/en/settings/prompts` → `/en` stayed in `/en` throughout (HTTP 200).
2. **Create & Edit Project:** Created `"ZAM Phase 4A QA"`, edited via header `EditProjectDialog` to `"ZAM Phase 4A QA Edited"` (`idea: "Cyberpunk courier story"`, `worldSetting: "Neo-Tokyo 2099"`), verified `"Saved"` toast, header update, and persistence across `page.reload()`.
3. **Create & Select Episodes:** Created `"Episode 1: Opening"` and `"Episode 2: Confrontation"`; clicked Episode 1 to open its script editor.
4. **Script Edit, Save, Reload & Continue Editing:** Verified Idea, Outline, and Generated Script were all editable `<textarea>`s (`count = 3`) even when empty; entered text, clicked `Save` (`"Saved"`), reloaded browser (`page.reload()`), confirmed all 3 fields persisted; appended `"\nKAI: Time to move."`, saved, reloaded again, and confirmed continuation persisted.
5. **Episode Switching & Isolation:** Returned to Episodes, opened Episode 2, confirmed empty initial fields (no Episode 1 bleed-over), saved Episode 2 script across reload, returned to Episode 1 and confirmed Episode 1 script remained intact.
6. **Regression & Cleanup:** Navigated `Characters`, `Storyboard`, `Preview` tabs cleanly (no Next.js error overlays, 0 HTTP 4xx/5xx responses). Verified `EditProjectDialog` on Dashboard `ProjectCard` loaded persisted fields, then deleted `"ZAM Phase 4A QA Edited"` and reloaded `/en` (leaving existing `"Spidey"` project untouched).

---

## 4. Screenshots of Verified Screens
- **Host-verified final screenshot:** `C:/Users/Admin/.gemini/antigravity/brain/623ba0e8-8660-4a50-9d61-c43fff532d06/browser_evidence/d20c072a-4166-4b49-9400-beb4d84e9ae0/final_step_32.png`
- Additional session screenshots captured by the QA browser subagent (`d20c072a-4166-4b49-9400-beb4d84e9ae0`) covering `/en` Dashboard, Settings, Prompt Templates, Episodes, Edit Project modal, Episode 1 Script Editor (saved & reloaded), Episode 2 isolation, Characters/Storyboard/Preview tabs, and post-delete `/en`.

---

## 5. Remaining Issues (Outside Phase 4A Scope)
1. **React Hydration Mismatch on `/en` Dashboard:** Console logged 1 pre-existing hydration mismatch warning on `/en` (likely from `ProjectCard` `toLocaleDateString` locale/ICU formatting or `@base-ui/react` `DialogTrigger` IDs / nested `<button>` inside `<Link>`).
2. **Pre-existing Upstream ESLint Errors:** 18 errors and 80 warnings remain in untouched upstream files (`storyboard/page.tsx`, `characters/page.tsx`, `shot-card.tsx`, `veo.ts`, `registry.ts`, etc.).
3. **Untouched Security/Data Bugs (Planned for Next Phase):**
   - `POST /api/projects/[id]/shots/[shotId]/upload` still writes `firstFrame`/`lastFrame`/`sceneRefFrame` to dropped pre-`0051` columns.
   - `ShotDrawer` frame prompt edits (`startFrameDesc`/`endFrameDesc`) still target `PATCH .../shots/[shotId]` instead of `PUT .../assets`.
   - `agent-bindings` routes lack `assertProjectOwnership`; `generate/route.ts` skips sub-entity `projectId` checks; `/api/uploads/[...path]` lacks `Range` streaming.
   - `VersionCompare` renders identical shots; EN Storyboard retains `"生成首尾帧提示词"`; `useProjectPrompts` toggle is ignored by `resolver.ts`.

---

## 6. Functionality Not Yet Tested
- Paid AI generation endpoints (`script_outline`, `script_generate`, `character_extract`, `single/batch_character_image`, `shot_split`, keyframe/reference frame & video generation, `Auto-Run`).
- FFmpeg video assembly (`video_assemble`, `merge-episodes`) and ZIP export (`/download`).
- Manual non-AI Character / Shot creation (requires Phase 4B/4C UI additions).

---

## 7. Next Implementation Priority
- **Wait for user review and approval** of Phase 4A before starting **Phase 4B / Next Milestone**:
  1. Fix `shots/[shotId]/upload`, `ShotDrawer` `shot_assets` saving, and `agent-bindings`/sub-entity ownership hardening.
  2. Fix FFmpeg SRT timing / audio preservation (`xfade`) / HTTP `Range` video streaming and Seedance reference-image duplication.
  3. Complete non-AI manual Character/Shot creation, remaining i18n cleanup, hydration warning fix, and ESLint cleanup.

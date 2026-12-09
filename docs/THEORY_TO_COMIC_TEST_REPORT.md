# Theory-to-Comic Verification & Test Report (`Phase 6A + 6B + 6C`)

**Date:** 2026-12-07  
**Verification Policy:** Zero real paid external AI API calls; verified using controlled local HTTP OpenAI-compatible text/image mock server (`phase6_mock_daemon.mjs`), local FFmpeg (`9.0.2`) PNG generation/composition, SQLite persistence checks, TypeScript/ESLint/Next.js production build, and Chromium browser E2E QA.

---

## 1. Automated Verification Summary

| Check | Scope | Result | Measured Details |
|---|---|---|---|
| `pnpm exec tsc --noEmit` | Full repo TypeScript check | PASS (exit `0`) | Zero errors after final edit |
| `pnpm lint` | Full repo ESLint | PASS (exit `0`) | `0` errors (`75` non-blocking warnings) |
| `$env:DISABLE_STANDALONE='1'; pnpm build` | Production Next.js 16.1.6 Turbopack build | PASS (exit `0`) | `42s` compile, all 11 static pages + all Theory/Character API routes built |
| `phase6_test_suite.mjs` (`node --test`) | Unit + Full Theory-to-Comic Integration | PASS (`2/2`) | `0` failures, `0` skipped (`2.09s`) |
| Live Browser QA (`/en`, `http://localhost:3000`) | Interactive Chromium UI + Persistence + Regression | PASS | `0` console errors, `0` hydration warnings |
| Paid External AI Providers | Live OpenAI/Gemini/Kling/DashScope API keys | NOT RUN (by policy) | Mocked locally; real-key verification deferred to operator |

---

## 2. Detailed Scenarios Tested

### Unit Tests (`phase6_test_suite.mjs`)
- JSON payload extraction from markdown-fenced LLM output and runtime rejection of malformed Theory Analysis / Story Foundation JSON.
- Image adapter capability mapping (`getImageModelCapabilities` across `gemini`, `openai`, `kling`, `dashscope`).

### Full API & DB Integration (`phase6_test_suite.mjs`)
- **Mode Separation & Ownership:** Existing `'storyboard'` default preserved alongside `'theory_to_comic'`; cross-user `/theory` access blocked (`404`).
- **Multilingual Theory Input & Failure Safety:** Empty theory rejected (`400`); Roman Hindi + English crossover concept saved and persisted; Universe X vs Universe Y kept distinct; `userFacts` vs `aiSuggestions` separated; malformed AI JSON returned `422` without overwriting prior valid analysis.
- **Story Approval Gate & Selective Regen:** Character extraction before story approval returned `409`; regenerating `"synopsis"` preserved `"logline"`; approving story unlocked extraction.
- **Character Intelligence & AU Reconciliation:** Extracted `Spider-Man` (`Universe X`), excluded organizations (`The X-Men`) from character table, flagged `Peter Parker` (`Universe Y`) as AU reconciliation candidate, created linked AU record via `/reconcile`, and verified repeat extraction creates `0` duplicates.
- **Character Sheets, Composite, Versioning & Approval:** Generated 5-view turnaround pack (`master_portrait`, `full_body_front`, `three_quarter`, `full_body_side`, `full_body_back`) + FFmpeg `composite_sheet` PNG; regenerated `v2` & restored `v1` via `/activate`; rejected invalid `.svg` upload (`400`); verified narrative-only Bible edits preserve `approvalStatus === 'approved'`; blocked approving nonexistent `assetId` (`400`); approved both characters -> verified `stage === 'ready_for_comic_planning'`; verified post-approval story edit flags `isStale = 1` without deleting `approvedAssetId`.

### Live Browser QA (`http://localhost:3000/en`, `a70358b1-83e1-4ea1-b6c2-af2c28158a85`)
- Configured MockText6 + MockImg6 in `/en/settings` with Video Model unset (`--`).
- Created `"Phase 6 Browser Incursion"` (`Theory to Comic`), saved theory + reloaded page (`652` chars persisted), ran Analyze Theory, generated Story Foundation, edited Logline + reloaded (`Saved` persisted), clicked `Approve Story & Continue` -> `"Approved Canon"`.
- Extracted characters -> resolved `Peter Parker` via `Keep Separate (Link AU)`, edited Spider-Man Character Bible (`v2`), ran `Generate Turnaround Pack` (9 `<img>` previews including `Composite Sheet` rendered cleanly), tested Lightbox zoom modal, generated Master Portrait for AU `Peter Parker`, approved both Master References -> verified green `"Ready for Comic Planning"` banner survived full page reload.
- Confirmed `"Spidey"` opens cleanly in `/episodes` (read-only) and deleted temporary QA project via Dashboard Delete confirmation.

---

## 3. Bugs Discovered & Fixed During Verification
1. **Client Bundle `better-sqlite3`/`fs` Leak:** Moved `CHARACTER_SHEET_VIEWS` & `buildDefaultCharacterBible` to pure browser-safe `src/lib/theory/constants.ts`.
2. **Async `better-sqlite3` Transactions:** Converted 5 `db.transaction(async (tx) => ...)` calls to synchronous `.run()` transactions (`TypeError: Transaction function cannot return a promise`).
3. **AU Alias Matching Miss:** Extended `uncertainMatch` in `character-intelligence.ts` to detect cross-universe overlap across `name` + `aliases`.
4. **FFmpeg Multi-Input Composite Normalization:** Added `format=rgba,...,setsar=1` in `composeCharacterSheetGrid` for heterogeneous PNG inputs.
5. **Theory `"Unsaved changes"` Indicator Loop:** Isolated `onWorkflowUpdate` via refs in `theory-workspace.tsx` so saving does not re-trigger the dirty-tracking effect; fixed `story/approve` preserving user-chosen project title cleanly.

# Phase 6A — Architecture & Reuse Analysis (`ZAM AI Comic Builder Pro`)

**Date:** 2026-12-07  
**Foundation Codebase:** `d:\Project_Comi` (Next.js `16.1.6`, React `19.2.3`, SQLite + `better-sqlite3` + Drizzle ORM, Zustand, `next-intl`, FFmpeg `9.0.2`)

---

## 1. Repository Audit Summary

Before adding Theory-to-Comic capabilities, the full repository (`src/lib/`, `src/app/`, `src/components/`, `drizzle/`) was audited:
- **Database & Migrations:** `drizzle/0000`–`0053` + `src/lib/db/index.ts` lazy Proxy, WAL mode, `foreign_keys = ON`, `ensurePerformanceIndexes` (14 hot indexes), and automatic Drizzle `runMigrations()` on Node startup (`src/instrumentation.ts`). Note that `0051` has `when = 1778600000000`, so `0054_add_theory_to_comic.sql` uses `when = 1797000000000` to execute reliably after `0051`–`0053`.
- **AI Providers & Limits:** `src/lib/ai/provider-factory.ts` instantiates `OpenAIProvider`, `GeminiProvider`, `KlingImageProvider`, and `DashScopeImageProvider` implementing `AIProvider` (`generateText`, `generateImage`).
- **Image Provider Capability Truth (Derived Directly from Adapters):**
  - `gemini` (`GeminiProvider`): Supports `generateText` (vision + text), `generateImage`, **multi-image reference conditioning** (`options.referenceImages` + `options.referenceLabels`), and `aspectRatio` hints.
  - `openai` (`OpenAIProvider`): Supports `generateText` (vision + text), `generateImage` (`size`, `aspect_ratio` for compat endpoints, `b64_json` / URL). Does **not** accept `referenceImages` in `images.generate`.
  - `kling` (`KlingImageProvider`): `generateImage` only (`aspect_ratio`, JWT auth). Throws on `generateText`. Does **not** pass `referenceImages`.
  - `dashscope` (`DashScopeImageProvider`): `generateImage` only (`wan`/`qwen`/`z-image` sizes). Throws on `generateText`. Does **not** pass `referenceImages`.
- **Prompt System:** `src/lib/ai/prompts/registry.ts` (slot decomposition) + `src/lib/ai/prompts/resolver.ts` (project `useProjectPrompts` > global override > code default).
- **Task Queue & Uploads:** `src/lib/task-queue/` SQLite polling worker + `src/lib/upload-validation.ts` (10MB image, 50MB audio, `isSafeUploadPath`) + `/api/uploads/[...path]` Range-capable streaming.

---

## 2. Feature-Gap & Reuse Matrix

| Capability | Category | Existing Assets Reused | Phase 6A/6B/6C Extension |
|---|---|---|---|
| Project & Multi-user Ownership | **Implemented & Reusable** | `projects`, `assertProjectOwnership`, `getUserIdFromRequest`, `apiFetch` | Add `creation_mode`, `theory_workflow_stage`, `approved_story_version_id` on `projects` |
| Dashboard Project Creation | **Implemented, Needs Extension** | `CreateProjectDialog`, `ProjectCard`, Dashboard SSR | Add mode choice (`Theory to Comic` vs existing `Storyboard`) & route `theory_to_comic` cards to `/project/[id]/theory` |
| Theory Intake & Analysis Engine | **Missing -> New Service** | `resolveAIProvider`, `resolvePrompt`, `PROMPT_REGISTRY` | Add `theory_inputs`, `theory_analyses`, JSON schema validators distinguishing user canon vs AI suggestions |
| Story Foundation & Approval Gate | **Missing -> New Service** | Versioning pattern from `storyboard_versions` | Add `story_foundations` (versioned drafts, section editing, selective section regeneration, `Approve Story & Continue` gate) |
| Character Identity & Relations | **Implemented, Needs Extension** | `characters`, `character_relations`, `character_costumes` | Add `role`, `universe_name`, `faction`, `aliases`, `bible_json`, `bible_version`, `visual_profile_json`, `approval_status`, `approved_asset_id`, `source_story_version_id` |
| Character Sheet Views & Versions | **Partially Implemented** | `characters.reference_image`, `reference_image_history`, `/upload` API | Add `character_assets` table (mirrors `shot_assets` versioning/active flag), view-level generation + FFmpeg deterministic composite sheet, human approval gate |
| Image Generation & Model Guard | **Implemented, Needs Extension** | `createAIProvider`, `useModelStore`, `useModelGuard` | Add `getImageModelCapabilities`, text/image-only guard (no video model required) |
| Episode Screenplay, Storyboard & Video Export | **Implemented & Reusable** | Entire episode/storyboard/video/FFmpeg stack | Preserved 100% unchanged; ready to consume approved `characters` & `character_assets` in Phase 6D |

---

## 3. Modular Service Architecture (`src/lib/theory/`)

1. **Theory Intake (`src/lib/theory/types.ts`, `validators.ts`)**: Stores verbatim raw theory (`theory_inputs`) separately from AI interpretations (`theory_analyses`), with hashes for downstream staleness checks.
2. **Theory Intelligence Engine (`src/lib/theory/analyzer.ts`)**: Calls configured text provider using `PROMPT_REGISTRY` (`theory_analysis`) to produce runtime-validated JSON separating user facts (`userFacts`) from AI proposals (`aiSuggestions`), keeping distinct universes (e.g., Universe X vs Universe Y) unmerged.
3. **Story Foundation Engine (`src/lib/theory/story-generator.ts`)**: Produces structured comic foundations (logline, premise, synopsis, story world, conflict, motivations, structure, plot beats, emotional arc, visual direction, issue outline), supports single-section regeneration without overwriting unrelated sections, and enforces explicit `Approve Story & Continue`.
4. **Character Intelligence & Bible Manager (`src/lib/theory/character-intelligence.ts`)**: Extracts characters strictly from approved story + original theory, runs alias/universe-aware duplicate detection & reconciliation (preventing same-name cross-universe collisions, linking AU counterparts via `character_relations`), and builds structured `CharacterBible`.
5. **Character Sheet Studio (`src/lib/theory/character-sheets.ts`)**: Generates master portrait first, conditions additional turnaround/expression/costume/action views using the master reference where `getImageModelCapabilities().supportsReferenceConditioning` is true, and composes a labeled multi-view composite sheet (`composite_sheet`) via local FFmpeg without discarding individual view assets.
6. **Workflow & Approval Orchestrator (`src/lib/theory/workflow.ts`)**: Computes durable server-side workflow stage transitions (`theory → analysis → story_draft → story_approved → character_bible → character_sheets → ready_for_comic_planning`), checks approval gates, and flags downstream character staleness if an approved story is edited.

---

## 4. Safety & Backward Compatibility Rules

- Additive SQLite migration (`drizzle/0054_add_theory_to_comic.sql`): zero dropped tables/columns; all pre-existing projects (`creation_mode = 'storyboard'`) continue opening `/episodes` seamlessly.
- Existing `characters.referenceImage` and `referenceImageHistory` stay synchronized with active `character_assets` so storyboard/video generation remains backward-compatible.
- No new npm dependencies required; composite sheet composition uses the verified system `ffmpeg` binary (`9.0.2`).

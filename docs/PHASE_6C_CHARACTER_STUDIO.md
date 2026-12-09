# Phase 6C — Character Intelligence, Character Bible & Sheet Studio

**Date:** 2026-12-07  
**Route Surface:** `/[locale]/project/[id]/theory/characters`

---

## 1. Existing Code Reused vs New Code Implemented

### Reused
- Existing SQLite `characters`, `character_relations`, and `character_costumes` tables & `/api/projects/[id]/characters/*` ownership/upload validation (`validateImageUpload`, `isSafeUploadPath`).
- Existing `resolveImageProvider` (`GeminiProvider`, `OpenAIProvider`, `KlingImageProvider`, `DashScopeImageProvider`) and `/api/uploads/[...path]` image serving.

### New Code Implemented
- `src/lib/theory/constants.ts` — Pure browser-safe `CHARACTER_SHEET_VIEWS` (9 individual views) and `buildDefaultCharacterBible` helper (kept free of Node `fs`/`better-sqlite3` imports for Next.js client bundling).
- `src/lib/ai/model-limits.ts` — Added `getImageModelCapabilities(protocol, modelId)` derived strictly from adapter implementations (`gemini` supports `referenceImages`; `openai`, `kling`, `dashscope` operate text-to-image without ref conditioning).
- `src/lib/theory/character-intelligence.ts` — Story-approved extraction (`409 STORY_NOT_APPROVED` gate), faction exclusion from character records, alias/universe duplicate detection, and ambiguous/cross-universe AU reconciliation candidates.
- `src/lib/theory/character-sheets.ts` — Prompt construction from approved Character Bible visual canon, versioned `character_assets` creation (`master_portrait` -> secondary views -> FFmpeg `format=rgba,scale=480:640,pad,setsar=1,hstack` deterministic `composite_sheet`), keeping individual views intact.
- API Routes:
  - `/api/projects/[id]/characters/extract-from-story`
  - `/api/projects/[id]/characters/reconcile`
  - `/api/projects/[id]/characters/sheets`
  - `/api/projects/[id]/characters/[characterId]/assets`
  - `/api/projects/[id]/characters/[characterId]/assets/[assetId]/activate`
  - `/api/projects/[id]/characters/[characterId]/approve`
- Frontend UI: `src/components/theory/character-bible-editor.tsx`, `src/components/theory/character-studio.tsx`, `src/app/[locale]/project/[id]/theory/characters/page.tsx`.

---

## 2. Consistency & Human Approval Controls

1. **Narrative vs. Visual Separation:** Updating `personality` or `storyInfo` increments `bibleVersion` cleanly without invalidating `approvedAssetId`; explicitly changing `visualProfile` transitions an approved character to `revision_needed` while retaining prior visual files.
2. **Versioned Character Sheet Assets (`character_assets`):** Every generated turnaround view, manual upload (`manual_upload`), and FFmpeg composite grid (`composite_sheet`) tracks `assetVersion`, `isActive`, `isMaster`, `prompt`, `sourceType`, `modelProvider`, and `modelId`. Users can zoom views in a lightbox, switch historical versions, upload custom PNG/JPG/WebP references, or promote a specific view as Master Reference.
3. **Explicit Approval Gate & Completion Endpoint:** `POST .../approve` requires an existing `completed` asset (`400` otherwise). When all project characters reach `approvalStatus = 'approved'`, the server persists `projects.theoryWorkflowStage = 'ready_for_comic_planning'` (Phase 6C endpoint; Phase 6D comic page generation intentionally omitted).

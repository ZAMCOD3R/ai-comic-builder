# Phase 6B — Theory Intake, Intelligence Engine & Story Foundation

**Date:** 2026-12-07  
**Route Surfaces:** `/[locale]`, `/[locale]/project/[id]/theory`, `/[locale]/project/[id]/theory/story`

---

## 1. Existing Code Reused vs New Code Implemented

### Reused
- Project creation modal & project ownership pattern (`src/components/create-project-dialog.tsx`, `src/components/project-card.tsx`, `src/app/api/projects/route.ts`, `assertProjectOwnership`, `apiFetch`).
- Language model factory & text-only guard (`resolveAIProvider`, `useModelStore`, `useModelGuard("text")`).
- Top bar `ProjectLayout` (`src/app/[locale]/project/[id]/layout.tsx`) and Dashboard card SSR (`src/app/[locale]/(dashboard)/page.tsx`).

### New Code Implemented
- `src/lib/theory/types.ts` — Strict TypeScript interfaces for `TheoryInputRecord`, `TheoryAnalysisPayload`, `StoryFoundationPayload`, `WorkflowStatusSummary`.
- `src/lib/theory/validators.ts` — `extractJsonPayload`, `validateTheoryAnalysisJson`, `validateStoryFoundationJson`, `hashTheoryInput` (never overwrites valid prior records on malformed AI output).
- `src/lib/theory/analyzer.ts` — `analyzeTheoryWithAI` (`THEORY_ANALYSIS_SYSTEM_PROMPT`), preserving distinct fictional universes (e.g., `Universe X` vs `Universe Y`), entities/aliases, factions as organizations, and separating `userFacts` (`source: "user_stated"`) vs `aiSuggestions` (`source: "ai_suggested"`).
- `src/lib/theory/story-generator.ts` — `generateStoryFoundationWithAI` generating cohesive Logline, Premise, Synopsis, Story World, Central Conflict, Character Motivations, 4-Act Structure, Plot Beats, Emotional Arc, Visual Direction, and Issue Outline with selective single-section regeneration.
- `src/lib/theory/workflow.ts` — Server-persisted workflow state & transitions (`syncTheoryWorkflowState`).
- API Routes: `/api/projects/[id]/theory`, `/api/projects/[id]/theory/analyze`, `/api/projects/[id]/theory/story`, `/api/projects/[id]/theory/story/approve`.
- Frontend UI: `src/components/theory/theory-nav.tsx`, `src/components/theory/theory-workspace.tsx`, `src/components/theory/story-foundation-editor.tsx`, and App Router pages under `src/app/[locale]/project/[id]/theory/`.

---

## 2. Persistence, Multilingual Support & Safety Rules

- **Creation Mode:** `CreateProjectDialog` lets creators choose `Storyboard / Video` (unchanged `/episodes` flow) or `Theory to Comic` (`creationMode: 'theory_to_comic'`), routing cards directly to `/project/[id]/theory`.
- **Theory Persistence:** Large freeform editor supporting English, Roman Hindi, Hindi, and mixed-language concepts, plus Genre, Tone, Visual Style, Story Length, and optional Universe/Character/Additional notes. Includes `1200ms` debounced autosave, explicit `Save Draft`, Saved/Unsaved/Saving/Error badge, and retry recovery.
- **Selective Story Regeneration & Versioning:** Every generation or restore creates a new versioned `story_foundations` record (`v1`, `v2`, ...). Regenerating one section (`logline`, `synopsis`, `plotBeats`, etc.) preserves all untouched sections.
- **Explicit Story Approval Gate:** `POST /api/projects/[id]/theory/story/approve` marks the chosen draft `'approved'`, records `projects.approvedStoryVersionId`, and unlocks Character Bible extraction. Editing an approved story afterwards preserves character visual assets while marking characters `isStale = 1` for review.

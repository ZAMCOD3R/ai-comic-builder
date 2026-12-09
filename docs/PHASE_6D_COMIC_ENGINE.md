# Phase 6D — AI Comic Story Planning & Breakdown Engine

## Overview

Phase 6D extends **ZAM AI Comic Builder Pro** from approved Story Foundations and Character Master Sheets (Phases 6A–6C) into complete sequential comic production: **Issue Configuration -> Page-by-Page Plan -> Plan Approval Gate -> Panel Breakdown & Lettering Extraction**.

## Core Modules & API Surface

- **Planner Service:** [planner.ts](file:///d:/Project_Comi/src/lib/comic/planner.ts)
  - `COMIC_PAGE_PLANNER_PROMPT` — System prompt enforcing layout variety (`splash_1`, `two_horizontal`, `three_horizontal`, `vertical_strips_3`, `hero_left_3`, `grid_4`, `cinematic_top_4`, `action_asymmetric_4`, `grid_6`, `spread_6`) and distinct sequential storytelling purposes (`establishing_scene`, `character_intro`, `conflict_escalation`, `emotional_dialogue`, `battle_sequence`, `revelation`, `cliffhanger`).
  - `generateComicPagePlan({ ai, issue, targetPageCount, planNotes, story, characters })` — Generates structured page beats, updates `targetPageCount` when changed, validates JSON via `extractJsonPayload`, and inserts `comic_pages` rows inside a synchronous transaction.
  - `COMIC_PANEL_BREAKDOWN_PROMPT` + `breakdownComicPageWithAI({ ai, issue, page, characters, previousPanelSummary })` — Breaks one planned page into sequential panels matching the selected template's slot count, resolves exact character IDs from project characters, carries `previousPanelSummary` continuity context across page boundaries, builds pure artwork prompts (`buildDeterministicPanelPrompt`) explicitly free of speech bubbles, and extracts editable `comic_text_objects` rows (`speech_bubble`, `thought_bubble`, `whisper_bubble`, `shout_bubble`, `narration_box`, `caption_box`, `sfx`).
- **Issue & Planning Endpoints:**
  - `GET / POST` [comics/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/route.ts) — Lists project comic issues, approved stories, character readiness, and creates issues with size presets (`DIMENSION_PRESETS`: `digital_portrait`, `us_comic`, `manga_b5`, `print_us_trade`, `custom`) and `ltr`/`rtl` reading direction.
  - `GET / PATCH / POST / DELETE` [comics/[issueId]/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/route.ts) — Loads full issue payload via `loadFullComicIssueData`, supports `action: "approve_plan"` (`planApprovedAt`), duplicates issues with pages/panels/text objects, and deletes issues cascade-cleanly.
  - `POST` [comics/[issueId]/plan/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/plan/route.ts) — Invokes `generateComicPagePlan`, returning HTTP `422` on malformed AI JSON and `409` if no approved Story Foundation exists.
  - `POST / PATCH / DELETE` [comics/[issueId]/pages/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/pages/route.ts) — Add, reorder, duplicate, update layout/style/beat fields non-destructively, or delete pages.
  - `POST` [comics/[issueId]/pages/[pageId]/breakdown/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/pages/[pageId]/breakdown/route.ts) — Triggers AI panel + dialogue breakdown for an individual page.
- **Navigation Gate:**
  - [theory-nav.tsx](file:///d:/Project_Comi/src/components/theory/theory-nav.tsx) — Adds **Step 4: Comic Studio** (`/[locale]/project/[id]/comics`) and quick launch CTA when `workflow.readyForComicPlanning` is satisfied.
  - [character-studio.tsx](file:///d:/Project_Comi/src/components/theory/character-studio.tsx) — Adds `"Open Comic Studio →"` button inside the `Ready for Comic Planning` milestone banner.

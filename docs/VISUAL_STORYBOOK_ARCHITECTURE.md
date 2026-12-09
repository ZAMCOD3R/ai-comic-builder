# Visual Storybook Architecture — ZAM AI Comic Builder Pro

## 1. End-to-End Pipeline

```text
Short User Idea (3+ lines) / Full Theory
   │
   ▼
[PUT /api/projects/[id]/theory] + [POST .../theory/analyze]
   │  Groq (`openai/gpt-oss-120b`) / Gemini (`gemini-3.5-flash-lite`)
   ▼
[POST /api/projects/[id]/theory/suggestions]  (Creative Suggestions: Accept / Reject / Edit / Regenerate)
   │
   ▼
[POST /api/projects/[id]/theory/story] -> [POST .../story/approve]
   │  Expanded Story Foundation (versioned in `story_foundations`)
   ▼
[POST /api/projects/[id]/characters/extract-from-story] + [/characters/sheets]
   │  Character Bibles + Locked Turnaround/Portrait Sheets (`characters`, `character_assets`)
   ▼
[POST /api/projects/[id]/storybook] (`action: "worlds"` & `action: "plan"`)
   │  Persistent `world_bibles` + `storybook_documents` + `storybook_chapters` + `storybook_blocks`
   ▼
Artwork Conditioning & Generation / Manual Upload
   │  [POST .../storybook/cover] & [POST .../storybook/blocks/[blockId]/generate]
   ▼
Automated Quality Checks + Editorial HTML Preview + Real A4/Letter PDF Export
   ├─ GET  /api/projects/[id]/storybook/preview  (rendered in UI via authenticated `apiFetch` -> `srcDoc`)
   └─ POST /api/projects/[id]/storybook/export   (Headless Chromium / Edge PDF -> `/api/uploads/projects/...`)
```

## 2. Core Modules

- `src/lib/ai/orchestrator.ts`: Task-routed Triple-AI coordinator (`Gemini`, `Groq`, `OpenAI`), server `.env.local` key resolution, automatic transient failover (`Gemini <-> Groq`), and live status probes (`getServerProviderOverview`, `testServerProviderConnectivity`).
- `src/lib/storybook/suggestions.ts`: Generates 4–5 context-aware narrative suggestions stored in `theory_analyses.creative_suggestions`, supports accept/reject/edit decisions, and applies accepted changes into new Story Foundation versions.
- `src/lib/storybook/world-builder.ts`: Builds structured `world_bibles` rows (architecture, landscape, atmosphere, lighting, dominant colors, hazards, visual motifs).
- `src/lib/storybook/planner.ts`: Plans an alternating multi-chapter editorial magazine composition using 10 block types (`narration`, `hero_illustration`, `character_intro`, `full_illustration`, `panel_sequence_2`, `panel_sequence_3`, `action_panel`, `dialogue_sequence`, `dramatic_reveal`, `closing_illustration`).
- `src/lib/storybook/artwork.ts`: Conditions block, panel, and cover prompts with active Character Sheets + World Bibles + previous artwork version history (`versions_json`).
- `src/lib/storybook/qc.ts`: Validates structure, artwork completeness, narrative presence, layout variety, language-script rules, and art/text prompt separation.
- `src/lib/storybook/html-renderer.ts`: Produces pure white `#ffffff` editorial print HTML (`@page` portrait margins, flowing prose without clipping, framed 2-panel and 3-panel comic grids).
- `src/lib/storybook/pdf-exporter.ts`: Renders HTML via local Chromium / Edge (`--headless=new --print-to-pdf`), saves versioned PDFs under `uploads/projects/<id>/storybooks/<bookId>/`, and falls back safely to downloadable HTML on systems without Chromium.

## 3. Database Schema (Additive Migration `0056_add_visual_storybook.sql`)

Preserves all legacy `projects`, `episodes`, `shots`, `characters`, and `comic_issues` tables while adding:
- Columns: `projects.language`, `theory_inputs.language`, `theory_inputs.reference_image_url`, `theory_analyses.creative_suggestions`
- Tables: `world_bibles`, `storybook_documents`, `storybook_chapters`, `storybook_blocks`

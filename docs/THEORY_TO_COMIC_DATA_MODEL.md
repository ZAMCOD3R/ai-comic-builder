# Theory-to-Comic Data Model (`0054_add_theory_to_comic.sql`)

All changes extend `d:\Project_Comi\src\lib\db\schema.ts` additively with cascading project/character foreign keys.

## 1. Extended Existing Tables

### `projects` (3 new columns)
| Column | Type | Default | Purpose |
|---|---|---|---|
| `creation_mode` | `TEXT NOT NULL` | `'storyboard'` | Distinguishes `'storyboard'` vs `'theory_to_comic'` |
| `theory_workflow_stage` | `TEXT NOT NULL` | `'theory'` | Server-persisted stage: `'theory' \| 'analysis' \| 'story_draft' \| 'story_approved' \| 'character_bible' \| 'character_sheets' \| 'ready_for_comic_planning'` |
| `approved_story_version_id` | `TEXT` | `NULL` | ID of active approved `story_foundations` row |

### `characters` (11 new columns)
| Column | Type | Default | Purpose |
|---|---|---|---|
| `role` | `TEXT` | `'supporting_hero'` | `'main_hero' \| 'main_villain' \| 'supporting_hero' \| 'supporting_villain' \| 'neutral' \| 'background' \| 'custom'` |
| `universe_name` | `TEXT` | `''` | Fictional universe label (e.g. `Universe X`, `Universe Y`) |
| `faction` | `TEXT` | `''` | Team/organization affiliation |
| `aliases` | `TEXT` | `'[]'` | JSON array of known aliases/codenames |
| `bible_json` | `TEXT` | `'{}'` | Structured Character Bible (`identity`, `personality`, `visualIdentity`, `storyInfo`, `meta`) |
| `bible_version` | `INTEGER NOT NULL` | `1` | Incremented on substantial Bible revisions |
| `visual_profile_json` | `TEXT` | `'{}'` | Visual canon isolated from narrative/personality edits |
| `approval_status` | `TEXT NOT NULL` | `'not_started'` | `'not_started' \| 'draft' \| 'generating' \| 'ready_for_review' \| 'approved' \| 'revision_needed' \| 'failed'` |
| `approved_asset_id` | `TEXT` | `NULL` | Specific approved `character_assets.id` master reference |
| `source_story_version_id` | `TEXT` | `NULL` | Story foundation version ID used when extracting/updating |
| `approved_at` | `INTEGER` | `NULL` | Unix timestamp of master approval |

> Existing `characters.reference_image`, `characters.reference_image_history`, `character_costumes`, and `character_relations` remain active and synchronized.

---

## 2. New Tables

### `theory_inputs`
Stores user-authored concepts cleanly separated from AI interpretations (`UNIQUE(project_id)`).
- `id`, `project_id` (FK `projects.id` ON DELETE CASCADE), `title`, `raw_theory`, `genre`, `tone`, `visual_style`, `story_length`, `universe_notes`, `character_notes`, `additional_instructions`, `raw_theory_hash`, `created_at`, `updated_at`.

### `theory_analyses`
Validated structured output from the Theory Intelligence Engine.
- `id`, `project_id` (FK cascade), `theory_id` (FK `theory_inputs.id` cascade), `raw_theory_hash`, `premise`, `main_conflict`, `genre_tags` (JSON), `tone_tags` (JSON), `universes` (JSON), `entities` (JSON), `factions` (JSON), `locations` (JSON), `relationships` (JSON), `themes` (JSON), `plot_beats` (JSON), `visual_requirements` (JSON), `ambiguities` (JSON), `user_facts` (JSON), `ai_suggestions` (JSON), `model_provider`, `model_id`, `created_at`, `updated_at`.

### `story_foundations`
Versioned Story Foundations supporting draft edits, selective section regeneration, restore, and explicit approval.
- `id`, `project_id` (FK cascade), `version_num`, `label`, `status` (`'draft' | 'approved' | 'superseded'`), `source_analysis_id`, `title`, `logline`, `premise`, `synopsis`, `story_world`, `central_conflict`, `character_motivations` (JSON), `story_structure` (JSON), `plot_beats` (JSON), `emotional_arc` (JSON), `visual_direction` (JSON), `issue_outline` (JSON), `edited_after_approval` (int 0/1), `approved_at`, `created_at`, `updated_at`.

### `character_assets`
Versioned Character Sheet views, composite sheets, and manual uploads (same architecture as `shot_assets`).
- `id`, `character_id` (FK `characters.id` cascade), `project_id` (FK `projects.id` cascade), `view_type` (`'master_portrait' | 'full_body_front' | 'full_body_side' | 'full_body_back' | 'three_quarter' | 'face_closeup' | 'expression_sheet' | 'costume_ref' | 'action_pose' | 'composite_sheet' | 'manual_upload'`), `costume_id`, `asset_version`, `is_active`, `is_master`, `approval_status` (`'draft' | 'approved' | 'rejected'`), `status` (`'pending' | 'generating' | 'completed' | 'failed'`), `prompt`, `file_url`, `source_type` (`'generated' | 'uploaded' | 'composed' | 'mocked'`), `model_provider`, `model_id`, `meta` (JSON), `created_at`, `updated_at`.

# ZAM AI Comic Builder — Feature Inventory

Complete inventory of user-facing and backend features in the baseline codebase, mapped to actual files and endpoints.

---

## 1. Dashboard & Project Management

| Feature | Description | Source Files |
|---|---|---|
| Multi-locale Routing | Supports `zh` (default), `en`, `ja`, `ko` via URL prefix & language switcher | `src/proxy.ts`, `src/i18n/routing.ts`, `src/components/language-switcher.tsx`, `messages/*.json` |
| Anonymous User Scoping | Cookie + `localStorage` UID (`ai_comic_uid`) scopes projects/agents/prompts per browser | `src/components/fingerprint-provider.tsx`, `src/lib/fingerprint.ts`, `src/lib/get-user-id.ts` |
| Project List Dashboard | Server-rendered grid of user's projects with status badge and creation date | `src/app/[locale]/(dashboard)/page.tsx`, `src/components/project-card.tsx` |
| Create Project | Modal dialog creating a project by title and navigating into project workflow | `src/components/create-project-dialog.tsx`, `POST /api/projects` |
| Delete Project | Hover delete button with confirmation dialog; cascades project DB records | `src/components/project-card.tsx`, `DELETE /api/projects/[id]` |

---

## 2. Global Settings, AI Providers & External Agents

| Feature | Description | Source Files |
|---|---|---|
| Provider Registry (Text/Image/Video) | Add/edit/delete provider configs in `localStorage` (`OpenAI`, `Gemini`, `Kling`, `DashScope`, `Seedance`, `UCloud Seedance`, `Veo`, `Wan`) | `src/app/[locale]/settings/page.tsx`, `src/components/settings/provider-section.tsx`, `provider-card.tsx`, `provider-form.tsx`, `src/stores/model-store.ts` |
| Remote & Manual Model Discovery | Fetches `/v1/models` or `/v1beta/models` (or static lists for Kling/UCloud/Wan/DashScope), plus manual `model_id` entry and checkbox selection | `POST /api/models/list`, `src/components/settings/provider-form.tsx` |
| Default Model Selection | Sets global default Text, Image, and Video models across workflow pickers | `src/components/settings/default-model-picker.tsx`, `src/hooks/use-model-guard.ts` |
| External Agent Management | CRUD for external workflow agents (`Bailian`, `Coze`, `Dify` in DB/caller; UI form exposes `Bailian` & `Coze`) across 9 workflow categories | `src/components/settings/agent-section.tsx`, `src/app/api/agents/**`, `src/lib/ai/agent-caller.ts` |
| Per-Project Agent Binding | Bind/unbind saved agents to specific pipeline steps per project | `src/components/agent-picker.tsx`, `src/stores/agent-store.ts`, `GET/PUT /api/projects/[id]/agent-bindings` |

---

## 3. Prompt Template & Preset System

| Feature | Description | Source Files |
|---|---|---|
| 16-Template Slot Registry | Modular prompt definitions with editable vs locked structural slots (`script_*`, `character_*`, `shot_*`, `frame_*`, `ref_*`, `video_*`) | `src/lib/ai/prompts/registry.ts`, `src/lib/ai/prompts/blocks.ts`, `GET /api/prompt-templates/registry` |
| Global & Project Prompt Editor | 3-pane editor supporting `Slots` mode, `Advanced` full-text mode, live preview, structural validation, and `useProjectPrompts` toggle | `src/app/[locale]/settings/prompts/page.tsx`, `src/components/prompt-templates/prompt-editor.tsx`, `slot-list.tsx`, `prompt-preview.tsx`, `advanced-editor.tsx` |
| Inline Prompt Drawer | Slide-over modal accessible from Script, Characters, and Storyboard pages to edit relevant prompt templates in context | `src/components/prompt-templates/prompt-edit-button.tsx`, `prompt-drawer.tsx` |
| Prompt Presets & Versioning | Save/apply reusable slot presets (`prompt_presets`) and archive/restore template history (`prompt_versions`) | `src/components/prompt-templates/preset-dialog.tsx`, `src/app/api/prompt-presets/**`, `src/app/api/prompt-templates/[promptKey]/versions/**` |

---

## 4. Episode Management & Script Import

| Feature | Description | Source Files |
|---|---|---|
| Episode List & CRUD | Grid of episodes with preview thumbnails, status badges, create/edit dialog, and delete (protects last remaining episode) | `src/app/[locale]/project/[id]/episodes/page.tsx`, `src/components/editor/episode-card.tsx`, `episode-dialog.tsx`, `src/stores/episode-store.ts`, `src/app/api/projects/[id]/episodes/**` |
| 4-Step Novel/Script Import Wizard | Upload `.txt`/`.docx`/`.pdf`/`.md` (up to 20MB) → extract text → AI character extraction + scope review → AI episode split + title review → commit episodes, characters & relations to DB | `src/app/[locale]/project/[id]/import/page.tsx`, `src/lib/import-utils.ts`, `src/app/api/projects/[id]/import/{parse,characters,split,generate,logs}/route.ts` |
| Import Process Logs | Persisted step-by-step logs and inspection view inside `/import` | `import_logs` table, `GET/DELETE /api/projects/[id]/import/logs` |
| Multi-Episode Video Merge | Select 2+ completed episodes and concatenate their `finalVideoUrl` clips into a single downloadable MP4 | `src/app/[locale]/project/[id]/episodes/page.tsx`, `POST /api/projects/[id]/merge-episodes` |

---

## 5. Script Editor

| Feature | Description | Source Files |
|---|---|---|
| Creative Idea & Story Outline | Editable textareas with 1.5s debounced auto-save, `onBlur` save, and unmount flush | `src/app/[locale]/project/[id]/episodes/[episodeId]/script/page.tsx`, `src/components/editor/script-editor.tsx` |
| Streaming AI Outline Generation | Streams timeline outline into `episodes.outline` from `idea` via AI SDK or bound agent | `ScriptEditor.handleGenerateOutline`, `POST /api/projects/[id]/generate` (`script_outline`) |
| Streaming AI Script Generation | Auto-generates outline if blank, then streams screenplay into `episodes.script` using `idea`, `outline`, and `worldSetting` | `ScriptEditor.handleGenerateScript`, `POST /api/projects/[id]/generate` (`script_generate`) |
| Script Viewing & Editing | Displays generated script (note: editable only when non-empty in current UI; empty state renders a non-editable `<div>`) | `src/components/editor/script-editor.tsx` |

---

## 6. Character & Relationship Management

| Feature | Description | Source Files |
|---|---|---|
| Episode Character Extraction | AI extracts characters (`main`/`guest`), visual hints, height, body type, performance style, and relationships from episode script, deduplicating against project characters | `src/app/[locale]/project/[id]/episodes/[episodeId]/characters/page.tsx`, `POST /api/projects/[id]/generate` (`character_extract`) |
| Project Character Directory | Lists `Main Characters` and `Guest Characters` grouped by episode; allows promoting `guest` → `main` | `src/app/[locale]/project/[id]/characters/page.tsx`, `PATCH /api/projects/[id]/characters/[characterId]` |
| Character Editing & 4-View Turnaround | Inline `onBlur` editing for name/description/visualHint, single or batch 4-view turnaround generation, prompt copy, custom image upload, and reference image history navigation | `src/components/editor/character-card.tsx`, `src/components/editor/characters-inline-panel.tsx`, `POST .../characters/[characterId]/upload`, `single_character_image`, `batch_character_image` |
| Character Relationships | Add and remove typed pairwise relationships (`character_relations`) injected as framing rules into shot/frame/ref prompts | `src/components/editor/character-relations.tsx`, `GET/POST/DELETE /api/projects/[id]/character-relations/**` |

---

## 7. Storyboard Editor & Shot Generation

| Feature | Description | Source Files |
|---|---|---|
| Dual Generation Modes | Per-episode toggle between `Keyframe Mode` (first + last frame) and `Reference Image Mode` (1–4 scene frames + `@图片N` refs) with independent versioned `shot_assets` | `src/components/editor/generation-mode-tab.tsx`, `src/lib/shot-asset-utils.ts`, `src/app/[locale]/project/[id]/episodes/[episodeId]/storyboard/page.tsx` |
| AI Shot Breakdown & Versioning | Splits script into shots + dialogues under a new `storyboard_versions` label (`YYYYMMDD-VN`) | `storyboard/page.tsx` (`handleGenerateShots`), `POST .../generate` (`shot_split`) |
| 3 Collaboration Views | List view (`ShotCard`, optionally grouped by `sceneId`), Kanban view (`ShotKanban`: 4 progress columns), and Compare view (`VersionCompare` — currently a UI shell) | `src/components/editor/shot-card.tsx`, `shot-kanban.tsx`, `version-compare.tsx` |
| Shot Detail Drawer | Slide-over editor with prev/next shot navigation, lightbox preview, text/frame/prompt/video actions | `src/components/editor/shot-drawer.tsx` |
| Keyframe & Reference Asset Workflows | Generate frame prompts (`generate_keyframe_prompts` / `generate_ref_prompts`), single/batch frame generation, video prompt generation (vision LLM), single/batch video generation, per-slot asset version switching | `shot-card.tsx`, `storyboard/page.tsx`, `PUT .../shots/[shotId]/assets`, `POST .../assets/[assetId]/activate` |
| Shot Metadata, Dialogues & AI Optimize | Edit shot prompt, camera direction, duration, transitions (`cut`/`dissolve`/`fade_in`/`fade_out`/`wipeleft`/`slideright`/`circleopen`), dialogues, plus AI text optimization modal | `src/components/editor/shot-card.tsx`, `src/components/editor/ai-optimize-button.tsx`, `PATCH .../shots/[shotId]` |
| Auto-Run & Retry Failed | One-click sequential pipeline (`handleAutoRun`) for missing steps and retry-failed loop (`handleRetryFailed`), plus ZIP asset export | `storyboard/page.tsx`, `GET /api/projects/[id]/download` |

---

## 8. Preview, Video Assembly & Export

| Feature | Description | Source Files |
|---|---|---|
| Final Video Preview | HTML5 video playback with mode switcher (`keyframe` vs `reference`) when both outputs exist, plus MP4 download | `src/app/[locale]/project/[id]/episodes/[episodeId]/preview/page.tsx` |
| Per-Shot Clip Timeline | Interactive clip player with prev/next stepping and thumbnail timeline strip | `episodes/[episodeId]/preview/page.tsx` |
| Final Video Assembly | Concatenates completed shot clips (`cut` demuxer or `xfade` transitions) + generates `.srt` subtitles from shot dialogues and burns them via FFmpeg | `POST /api/projects/[id]/generate` (`video_assemble`), `src/lib/video/ffmpeg.ts` |

---

## 9. Dormant / Backend-Only / Partially Wired Features

| Feature | Current State | Source Files |
|---|---|---|
| SQLite Task Queue Worker | Bootstrapped on server start (`2000ms` poll), but bypassed by `generate/route.ts` for all active UI actions | `src/lib/task-queue/*`, `src/lib/pipeline/*`, `src/instrumentation.ts` |
| Continuity Check | Backend route + vision LLM logic exists; zero frontend callers | `src/lib/pipeline/continuity-check.ts`, `POST /api/projects/[id]/continuity-check` |
| Emotion / Rhythm Curve | Backend route + `EmotionCurve` SVG component exist; neither is imported in UI | `src/components/editor/emotion-curve.tsx`, `POST /api/projects/[id]/emotion-analysis` |
| Mood Board | Table + `GET/POST/DELETE /api/projects/[id]/mood-board` exist; zero UI | `src/app/api/projects/[id]/mood-board/**` |
| Character Costumes & Shot Actions | Tables (`character_costumes`, `shot_actions`), costumes API, and `pipeline/frame-generate.ts` support exist; zero UI and bypassed by `generate/route.ts` | `src/app/api/projects/[id]/characters/[characterId]/costumes/route.ts`, `src/lib/db/schema.ts` |
| Scenes Table | `scenes` table and `ShotCard` grouping exist; `generate/route.ts` `shot_split` never creates `scenes` rows (only async `pipeline/shot-split.ts` does) | `src/lib/pipeline/shot-split.ts`, `storyboard/page.tsx` |
| Upload Script Dialog | Component + `POST /api/projects/[id]/upload-script` exist; unused in UI (replaced by `/import`) | `src/components/editor/upload-script-dialog.tsx`, `src/app/api/projects/[id]/upload-script/route.ts` |
| Prompt A/B Tests & Built-in Presets | `prompt_ab_tests` table and `BUILT_IN_PRESETS = []` array exist as empty/unused foundations | `src/lib/db/schema.ts`, `src/lib/ai/prompts/presets.ts` |
| Standalone CLI Scripts | Python CLIs for Kling and UCloud Seedance 2.0 (not invoked by Next.js) | `scripts/kling_video.py`, `scripts/ucloud_seedance2.py` |

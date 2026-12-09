# ZAM AI Comic Builder — UI/UX Reverse-Engineering Blueprint

> **Inspection Basis:** Combined live browser inspection on `http://localhost:3000` (Phase 3 UI/UX audit) and source-code inspection of `src/app/[locale]/**`, `src/components/**`, and `src/app/globals.css`.

---

## 1. Design System & Tokens

Although `src/app/[locale]/layout.tsx` sets `className="dark"` on `<html>`, both `:root` and `.dark` in `src/app/globals.css` (L54–156) define the **Studio Noir — Editorial Creative Light Paper Theme**:

### Color Palette
| Token | Value | Role |
|---|---|---|
| `--background` | `#FAFAF8` | Page canvas (warm off-white paper) |
| `--card`, `--popover`, `--sidebar`, `--elevated` | `#FFFFFF` | Cards, panels, drawers, modals |
| `--surface` | `#F5F5F2` | Secondary/recessed input & preview wells |
| `--surface-hover`, `--muted` | `#EEEEEA` / `#F0F0EC` | Hover surfaces, disabled/subtle fills |
| `--foreground`, `--text-primary` | `#1A1A1A` | Primary headings and body copy |
| `--text-secondary`, `--secondary-foreground` | `#6B6B64` / `#5A5A5A` | Subtitles, metadata |
| `--muted-foreground`, `--text-muted` | `#8A8A82` / `#A0A098` | Placeholders, empty state captions |
| `--primary` | `#E8553A` | Primary CTA accent (coral/vermilion), white `#FFFFFF` text |
| `--accent`, `--success` | `#10B981` | Completion states, active checks |
| `--warning` | `#F59E0B` | Stale / needs-frames / caution badges |
| `--destructive` | `#EF4444` | Delete actions, error states |
| `--border`, `--input`, `--border-subtle` | `#E8E8E3` | Hairline 1px borders (`--border-hover: #D0D0C8`) |
| `--ring`, `--glow-primary`, `--glow-accent` | `#E8553A40`, `#E8553A18`, `#10B98118` | Focus rings & ambient glows |

### Typography, Radii & Layout Metrics
- **Fonts (`src/app/[locale]/layout.tsx`):**
  - Display headings: `Playfair Display` (`--font-display`)
  - Body/UI: `Karla` (`--font-sans`)
  - Monospace (badges, timestamps, template keys, logs): `JetBrains Mono` (`--font-mono`)
- **Border Radius:** Base `--radius: 0.75rem` (`12px`), scaled `--radius-sm` (`0.6x`) through `--radius-4xl` (`2.6x`).
- **Layout Dimensions (Verified Live):**
  - Top header (`header` / `banner`): `56px` height (`h-14`), sticky, `border-b`.
  - Episode workflow sidebar (`ProjectNav`): `240px` fixed width (`w-60`) on desktop (`>= 1024px` `lg`), collapsing to a fixed bottom tab bar (`Script`, `Characters`, `Storyboard`, `Preview`) below `lg`.
  - Settings page container: Centered `896px` (`max-w-4xl`) stacked cards.
- **Animations (`globals.css:186–247`):** `fade-up`, `fade-in`, `page-in`, `shimmer`, `shimmer-slide`, `status-pulse`, `float`, `.stagger-1..6`.

---

## 2. Screen-by-Screen Layout & Component Hierarchy

### Screen 1: Dashboard (`/{locale}`)
- **Source:** `src/app/[locale]/(dashboard)/layout.tsx`, `page.tsx`, `src/components/create-project-dialog.tsx`, `project-card.tsx`.
- **Header (`56px`):** Left: `LogoIcon` + `AI Comic Builder` link (`/`). Right: `Prompt Templates` link (`/settings/prompts`), icon-only Settings gear (`/settings`), `LanguageSwitcher` dropdown (`中文`, `English`, `日本語`, `한국어`).
- **Main Content:**
  - Top bar: `My Projects` (`h1`), project count subtitle, primary `+ New Project` button.
  - Project Grid (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3`): Each `ProjectCard` shows title, formatted date, status badge (`Draft` / `Processing` / `Completed`), and hover trash button.
  - Empty state: Centered dashed border box with `Clapperboard` icon and `CreateProjectDialog` CTA.
- **Modals:**
  - `New Project`: Single `Project Title` input (`placeholder="My Epic Comic..."`), disabled `Create` button until non-empty. Submits `POST /api/projects` and routes to `/{locale}/project/{id}/script` (which redirects to `/episodes`).
  - `Delete Project`: Confirmation modal (`Cancel`, `Delete` destructive button) calling `DELETE /api/projects/{id}`.

### Screen 2: Project Episodes (`/{locale}/project/{id}/episodes`)
- **Source:** `src/app/[locale]/project/[id]/layout.tsx`, `episodes/page.tsx`, `episode-card.tsx`, `episode-dialog.tsx`.
- **Header (`ProjectLayout`):** Back arrow (`/{locale}`), `project.title` (`h1`), `项目提示词` link (`/{locale}/settings/prompts?scope=project&projectId={id}`), Settings gear, `LanguageSwitcher`.
- **Content Area:**
  - Header bar: `Episodes` + count, `Import Log` (links to `/import`), `Characters` (`/characters`), `Merge Videos` toggle (disabled unless >=2 completed episodes), `+ New Episode`.
  - Grid of `EpisodeCard`s (`EP.01`, status badge, video thumbnail/placeholder `"Video pending"`/`"无视频"`, title, description, hover menu for Edit / Delete) + dashed `+ New Episode` card.
  - Empty state: Dashed well with `+ New Episode` and `Upload Script` (linking to `/import`).
  - Merge mode: Checkboxes on completed episodes + floating bottom bar (`Merge Selected Videos`) opening video player + download modal.
- **Modal (`EpisodeDialog`):** Title input (shows i18n label bug `"Episodes *"` in EN), `Description` textarea (`bg-[--surface]`), `Keywords` input, `Cancel`, `Confirm`.

### Screen 3: Novel / Script Import (`/{locale}/project/{id}/import`)
- **Source:** `src/app/[locale]/project/[id]/import/page.tsx`.
- **Layout:** `Back to Episodes` link + two-column workspace:
  - **Left Stepper:** 4 step cards (`1 Parse Text`, `2 Extract Characters`, `3 Auto Split`, `4 Create Episodes`) with `idle | running | done | error` badges + toggle for historical `import_logs` inspection.
  - **Right Workspace:**
    - Dropzone (`.txt`, `.docx`, `.pdf`, `.md`, `.markdown`, max 20 MB; `<input accept="">` currently blank) + `Start Import` button.
    - Live monospace log viewer.
    - Interactive **Character Review** grid (click `main`/`guest` badge to toggle scope) and **Episode Review** list (edit title, remove episode) + Retry button on error.

### Screen 4: Episode Script (`/{locale}/project/{id}/episodes/{epId}/script`)
- **Source:** `episodes/[episodeId]/layout.tsx`, `components/editor/project-nav.tsx`, `script-editor.tsx`.
- **Navigation Shell:** Left `ProjectNav` (`w-60` desktop, bottom bar mobile): `Back to Episodes` + 4 numbered steps (`1 Script`, `2 Characters`, `3 Storyboard`, `4 Preview`).
- **Main Content:**
  - Toolbar: `Script` heading, save status indicator, `Prompt` button (opens `PromptDrawer` for `script_outline` & `script_generate`).
  - `CREATIVE IDEA` card: Full-width auto-saving `<textarea>` (1.5s debounce + `onBlur`).
  - 2-column grid (`lg`):
    - Left `STORY OUTLINE`: `InlineModelPicker` (`text`), `AgentPicker` (`script_outline`), `Generate Outline` button (disabled when `idea` empty), auto-saving `<textarea>`.
    - Right `GENERATED SCRIPT`: `InlineModelPicker` (`text`), `AgentPicker` (`script_generate`), `AI Generate Script` button (disabled when `idea` empty), script editor (editable `<textarea>` when script exists; **non-editable `<div>` placeholder when `script` is empty**).

### Screen 5: Characters (`episodes/{epId}/characters` & `project/{id}/characters`)
- **Source:** `episodes/[episodeId]/characters/page.tsx`, `project/[id]/characters/page.tsx`, `character-card.tsx`, `character-relations.tsx`.
- **Episode Characters:**
  - Toolbar: `Characters (N)`, `AgentPicker` (`character_extract`), `InlineModelPicker` (`text`), **always-enabled** `Parse Characters` button, `InlineModelPicker` (`image`), `Batch Generate Images` (shown only when any character lacks `referenceImage`), `Prompt` drawer (`character_extract`).
  - Grid of `CharacterCard`s: Editable `name`, `description`, `visualHint` (`onBlur` save), `scope` badge (`main`/`guest` + promote button), 4-view turnaround preview, image history `<` `>` switcher, `Generate` button, `Upload` image button, `Copy Prompt` button, `Delete` button.
  - `CharacterRelations` panel: Source/target character `<select>`s, relation type + description, add/delete rows.
- **Project Characters:**
  - No `ProjectNav` sidebar; circular back button to `/episodes`; subtitle (`{count} episodes` — currently hardcoded/buggy `0 episodes` when `episodes` array isn't mapped properly or before load); `Main Characters` grid, `CharacterRelations`, and `Guest Characters` grouped by episode.

### Screen 6: Storyboard (`episodes/{epId}/storyboard`)
- **Source:** `episodes/[episodeId]/storyboard/page.tsx`, `shot-card.tsx`, `shot-drawer.tsx`, `shot-kanban.tsx`, `version-compare.tsx`, `characters-inline-panel.tsx`, `generation-mode-tab.tsx`, `video-ratio-picker.tsx`, `ai-optimize-button.tsx`.
- **Header & Controls:**
  - `Storyboard (N shots)`, `Prompt` drawer (9 keys), `GenerationModeTab` (`Keyframe Mode` vs `Reference Image Mode`), View switcher (`List` / `Kanban` / `Compare`), `Download Assets` ZIP link.
  - Version tabs (`V1`, `V2`, ... + `+ New Version` button).
  - Collapsible `CharactersInlinePanel`: Horizontal strip of episode characters with quick single-image generation.
  - **4-Row Batch Operation Card** (differs slightly by mode):
    - Row 1: `InlineModelPicker` (`text`) + `AgentPicker` (`shot_split`) + `Generate Shots` (enabled even with empty script).
    - Row 2 (Keyframe): `InlineModelPicker` (`text`) + `AgentPicker` (`keyframe_prompts`) + `生成首尾帧提示词`, plus `InlineModelPicker` (`image`) + `Batch Generate Frames` + Overwrite/Regen toggle.
    - Row 2 (Reference): `InlineModelPicker` (`text`) + `AgentPicker` (`ref_image_prompts`) + `Generate Ref Prompts`, plus `InlineModelPicker` (`image`) + `Batch Generate Ref Images` + Overwrite/Regen toggle.
    - Row 3: `InlineModelPicker` (`text`) + `AgentPicker` (`video_prompts`/`ref_video_prompts`) + `Batch Generate Video Prompts`.
    - Row 4: `InlineModelPicker` (`video`) + `VideoRatioPicker` (`16:9`, `9:16`, `1:1`, `Auto`) + `Batch Generate Videos` + Overwrite/Regen toggle.
    - Footer: `Auto Run All` (scans missing steps and executes sequentially) + `Retry Failed` (when failures occurred) + progress bar.
- **3 Views:**
  - **List (`ShotCard`):** Optionally grouped by `sceneId`. Each card shows sequence, status badge, stale badge, duration, `transitionIn`/`transitionOut` `<select>`s, 4 collapsible pipeline steps (`Text` with `AiOptimizeButton`, `Frames`/`Ref Images` up to 9 cards with per-card model picker & version arrows & frame upload, `Video Prompt`, `Video` player + version arrows), dialogues editor, and `Open editor` button.
  - **Kanban (`ShotKanban`):** 4 columns (`Needs Frames`, `Needs Video Prompt`, `Needs Video`, `Completed`) with column-level batch triggers; clicking a shot opens `ShotDrawer`.
  - **Compare (`VersionCompare`):** Side-by-side shell (currently displays identical current shots in both columns).
- **Slide-over `ShotDrawer`:** Prev/Next shot navigation, Escape close, lightbox media zoom, full text/frame/video editing controls (note: `startFrameDesc`/`endFrameDesc` edits fail silently on save).

### Screen 7: Episode Preview (`episodes/{epId}/preview`)
- **Source:** `episodes/[episodeId]/preview/page.tsx`.
- **Layout:** `Preview` heading (`done / total shots completed`), mode toggle (`keyframe` / `reference` when both exist), `Assemble Final Video` button (enabled even when 0 shots exist).
- **Populated State:** Large HTML5 `<video>` player for `finalVideoUrl` + Download button; below it, per-shot clip player with Prev/Next controls and clickable thumbnail timeline strip.
- **Empty State:** Dashed box `"No shots yet. Generate shots from the script first."`.

### Screen 8: Settings (`/{locale}/settings`) & Prompt Templates (`/{locale}/settings/prompts`, `/{locale}/project/{id}/prompts`)
- **Settings (`/settings`):**
  - `Default Models`: 3 `<select>` dropdowns (Text, Image, Video).
  - `Prompt Templates` navigation card.
  - `Agents` section: `+ Add Agent` inline form (`Name`, `Platform`: Bailian/Coze, `Category`: 9 options, `App ID`, `API Key` with show/hide eye toggle, `Description`) + table of saved agents.
  - `Language Models` / `Image Models` / `Video Models`: `+ Add Provider` creates an instant `New Provider` pill card + inline editor (`Name`, `Protocol` buttons, `Base URL`, `API Key` or Kling `AK/SK`, `Fetch Models` button, manual model input, searchable model checkbox grid).
- **Prompt Templates (`/settings/prompts`):**
  - Category filter pills + 3-column workbench: Template list (16 prompts) | `SLOTS (N)` list | Editor (`Slots`/`Advanced` toggle, `Presets` modal with save/apply/delete, `Reset to Default`, `Save`, slot textarea + `Live Preview — Final Prompt`).
  - Note: `/project/{id}/prompts` only renders `ProjectPromptCards` toggle + cards (orphaned; header links directly to `/settings/prompts?scope=project&projectId={id}`).

---

## 3. Verified UI/UX, i18n & Accessibility Issues

1. **i18n Leaks in Non-ZH Locales:** `"项目提示词"` (`project/[id]/layout.tsx`), `"生成首尾帧提示词"` (`storyboard/page.tsx`), `"百炼 (图片)"` / `"百炼 (视频)"` (`provider-form.tsx`), `"无视频"` (`episode-card.tsx`), Chinese `DEFAULT_INSTRUCTIONS` (`ai-optimize-button.tsx`), Chinese import step logs (`import/page.tsx`), and `project.generatingOutlineFirst` missing in `en/ja/ko.json`.
2. **Broken Locale Navigation:** Dashboard & Settings headers use `next/link` with unprefixed `/`, `/settings`, `/settings/prompts`, dropping `/en` (`/ja`, `/ko`) back to default `/zh`.
3. **Interactive/Form Gaps:** Empty `Generated Script` is a non-editable `<div>`; no manual `Add Character` or `Add Shot` buttons exist; `ShotDrawer` frame prompt edits don't save; `New Episode` modal uses label `"Episodes *"` and mismatched `bg-[--surface]` on Description; Import `<input type="file">` has empty `accept=""`.
4. **Disabled-State & Data Bugs:** `Parse Characters`, `Generate Shots`, and `Assemble Final Video` stay clickable when prerequisites are empty; Project Characters page displays `0 episodes` despite existing episodes.
5. **Accessibility & Layout Polish:** Nested interactive elements (`<button>` inside `<button>` in provider pills; `<button>` inside `<a>` in Episodes empty state); missing `aria-label` on icon-only buttons/links; missing `<main>` landmark on Episodes; Language dropdown overlaps `+ New Project` button on Dashboard; `/settings/prompts` `Save` button clips slightly at ~820px width.

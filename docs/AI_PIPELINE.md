# ZAM AI Comic Builder — AI Generation Pipeline & Prompt System

Complete end-to-end trace of **Story → Script → Characters → Storyboard → Keyframes / Reference Frames → Video → Final Export**, covering every trigger, API endpoint, prompt template, AI provider, payload, DB mutation, failure path, and mode divergence.

---

## 1. Execution Paths: Sync/Stream (`generate/route.ts`) vs. Async Worker (`src/lib/pipeline/*`)

1. **Primary UI Path (`POST /api/projects/[id]/generate`, `maxDuration = 300`):**
   - Explicitly handles **24 `action`s** synchronously or via HTTP text streams (`streamText` / `TransformStream`).
   - Uses browser-supplied `modelConfig` (`{ text, image, video }`) from `useModelStore` (`localStorage`), or project-bound external agents (`agent_bindings`).
2. **Background Worker Path (`src/lib/task-queue/worker.ts` + `src/lib/pipeline/*.ts`):**
   - Bootstrapped once by `src/instrumentation.ts`; polls SQLite `tasks` table every `2000ms` (up to `maxRetries = 3`).
   - Registers 8 handlers: `script_outline`, `script_parse`, `character_extract`, `character_image`, `shot_split`, `frame_generate`, `video_generate`, `video_assemble`.
   - **Important Divergence:** Only unrecognized `action`s fall through to `enqueueTask()` in `generate/route.ts` (L299). Consequently, **the UI never triggers the async worker**, and `src/lib/pipeline/*.ts` has diverged in behavior from `generate/route.ts`.

---

## 2. Step-by-Step Pipeline Trace

### Step 0: Novel / Script Import (Multi-Episode Ingestion)
- **Path A — 4-Step Wizard (`src/app/[locale]/project/[id]/import/page.tsx`):**
  1. `POST .../import/parse`: `extractTextFromFile` (`.txt`, `.md`, `.docx` via `mammoth`, `.pdf` via `unpdf`), logs step 1 to `import_logs`.
  2. `POST .../import/characters`: Chunks text (`10000` chars), runs concurrent `generateText` (`import_character_extract` prompt, JSON mode, 1 retry), deduplicates characters (`frequency >= 2` → `main`), logs step 2.
  3. `POST .../import/split`: Chunks text + character summary, runs concurrent `generateText` (`script_split` prompt, 1 retry) → `{ episodes }`, logs step 3.
  4. `POST .../import/generate` (no AI): Inserts `characters` (`episodeId: null`), `character_relations`, `episodes`, `episode_characters`, logs step 4.
- **Path B — Quick Dialog (`src/components/editor/upload-script-dialog.tsx`, unused in UI):**
  - `POST .../upload-script`: Extracts `.txt`/`.docx`/`.pdf`, runs `script_split` LLM, inserts `episodes` directly (`targetMinutes` field ignored).

### Step 1: Story → Script Outline (`script_outline`)
- **Frontend Trigger:** `ScriptEditor.handleGenerateOutline` (`src/components/editor/script-editor.tsx`), also auto-called by `handleGenerateScript` if `outline` is empty.
- **API / Execution:** `POST /api/projects/[id]/generate` (`action: "script_outline"`), streaming text response.
- **Prompt / Agent:** Bound agent (`script_outline`) → `callAgentStream`; else `resolvePrompt("script_outline")` + `streamText` (`temperature: 0.7`) with user prompt `创意构想：${idea}`.
- **DB Writes:** `episodes.outline` (or `projects.outline`) + `updatedAt`.
- **Failure / Deps:** Requires non-empty `idea` and `modelConfig.text` (400 if missing); 422 on agent error.

### Step 2: Outline → Script Generate (`script_generate`) & Parse (`script_parse`)
- **2A. `script_generate`:**
  - **Trigger:** `ScriptEditor.handleGenerateScript`.
  - **API / Execution:** `POST .../generate` (`action: "script_generate"`), streaming response.
  - **Prompt / Agent:** Bound agent (`script_generate`) or `resolvePrompt("script_generate")` + `worldSetting` + `outline` + `buildScriptGeneratePrompt(idea)` (`temperature: 0.8`).
  - **DB Writes:** Pre-saves `idea`; saves streamed text into `episodes.script` (or `projects.script`).
- **2B. `script_parse`:**
  - **Trigger:** **No frontend trigger.** Exists in `generate/route.ts` (`handleScriptParseStream`) and async `src/lib/pipeline/script-parse.ts`.
  - **Quirk:** Stream handler validates `JSON.parse` on finish and updates `updatedAt`, **without saving the parsed JSON screenplay to DB**. Async handler auto-enqueues `character_extract`.

### Step 3: Characters Extraction & 4-View Turnaround
- **3A. `character_extract`:**
  - **Trigger:** `EpisodeCharactersPage.handleExtractCharacters` (`episodes/[episodeId]/characters/page.tsx`).
  - **API / Execution:** `POST .../generate` (`action: "character_extract"`), sync JSON.
  - **Prompt / Agent:** Bound agent (`character_extract`) or `resolvePrompt("character_extract")` + `buildCharacterExtractPrompt(script)`.
  - **DB Writes:** Deduplicates against existing project `characters` by lowercase name; updates matched chars (`description`, `visualHint`, `scope`) or inserts new chars (`episodeId: null`, `heightCm`, `bodyType`, `performanceStyle`); replaces `episode_characters` links for `episodeId`; replaces scoped `character_relations`.
  - **Deps:** Requires `script`.
- **3B. 4-View Turnaround (`single_character_image` / `batch_character_image`):**
  - **Trigger:** `CharacterCard.handleGenerateImage`, `CharactersInlinePanel.handleGenerate`, `EpisodeCharactersPage.handleBatchGenerateImages`.
  - **Prompt:** Calls `buildCharacterTurnaroundPrompt(description, name)` (`src/lib/ai/prompts/character-image.ts`) — **bypasses `registry.ts` `character_image` user overrides**.
  - **AI Call:** `resolveImageProvider` → `ai.generateImage(prompt, { size: "2560x1440", aspectRatio: "16:9", quality: "hd" })`.
  - **DB & Staleness:** Updates `characters.referenceImage` and appends to `referenceImageHistory`. In `single_character_image` only, resets completed `reference` `shot_assets` mentioning `character.name` back to `pending` (`fileUrl: null`).

### Step 4: Script → Storyboard Shot Split (`shot_split`)
- **Trigger:** `EpisodeStoryboardPage.handleGenerateShots` (`storyboard/page.tsx`), `+ New Version`, or `handleAutoRun`.
- **API / Execution:** `POST .../generate` (`action: "shot_split"`), sync JSON `{ shots: count }`.
- **Prompt / Agent:** Bound agent (`shot_split`) or `resolveSlotContents("shot_split")` with `maxDuration = getModelMaxDuration(videoModelId)` + `buildShotSplitPrompt` per ~8-scene chunk (`splitScriptByScenes`) + `characterRelations` framing rules + `worldSetting` + `targetDuration`.
- **DB Writes:** Creates new `storyboard_versions` row (`YYYYMMDD-VN`), inserts `shots` (prompt, `motionScript`, `videoScript`, `cameraDirection`, `duration`, `transitionIn/Out`, `compositionGuide`, `focalPoint`, `depthOfField`, `soundDesign`, `musicCue`) and `dialogues`. Does **not** create `scenes` rows (`sceneId` stays `null`) and does **not** seed `shot_assets` rows.
- **Deps:** Requires `script`; consumes `episode_characters`, `character_relations`, `worldSetting`.

---

## 3. Dual Generation Modes (`keyframe` vs. `reference`)

Mode is stored per project/episode (`generationMode: "keyframe" | "reference"`) and switched via `GenerationModeTab`. Both modes coexist independently inside `shot_assets` (`src/lib/shot-asset-utils.ts`) using `type` discrimination (`isActive = 1` for current version, `isActive = 0` for history).

### Mode A: First/Last Frame (`keyframe`)
1. **Generate Keyframe Image Prompts (`generate_keyframe_prompts`):**
   - **Trigger:** `EpisodeStoryboardPage.handleGenerateKeyframeAssets`.
   - **Prompt / AI:** Bound agent (`keyframe_prompts`) or `resolvePrompt("shot_split_keyframe_assets")` + `buildKeyframePromptsRequest` + `characterRelations` + regex visual style, **1 concurrent LLM call per shot**.
   - **DB:** Calls `insertAssetVersion` for `type: "first_frame"` and `type: "last_frame"` (`sequenceInType: 0`, `status: "pending"`, `characters`).
2. **Generate First & Last Frame Images (`single_frame_generate` / `batch_frame_generate`):**
   - **Trigger:** `ShotCard`, `ShotDrawer`, `ShotKanban`, `EpisodeStoryboardPage.handleBatchGenerateFrames`.
   - **Prompt / AI:** `buildFirstFramePrompt` (`frame_generate_first`) → `ai.generateImage` with shot character turnarounds (`referenceImages`); then `buildLastFramePrompt` (`frame_generate_last`) → `ai.generateImage` with `[firstFramePath, ...charRefs]`.
   - **Divergence:** `generate/route.ts` runs shots concurrently **without** previous-shot `last_frame` continuity, `costumes`, `colorPalette`, or `heightCm` (which exist only in dormant `src/lib/pipeline/frame-generate.ts`).
   - **DB:** Sets `shots.status = "generating"` → `"completed"`/`"failed"`; patches/inserts `first_frame` and `last_frame` `shot_assets`.
3. **Generate Video Prompt (`single_video_prompt` / `batch_video_prompt`):**
   - **Trigger:** `ShotCard`, `ShotDrawer`, `ShotKanban`, `EpisodeStoryboardPage.handleBatchGenerateVideoPrompts`.
   - **Prompt / AI:** Bound agent (`video_prompts`) or vision LLM (`ref_video_prompt` + `buildRefVideoPromptRequest` with `[firstFrame, lastFrame]` images). Prepends `Duration: {effectiveDuration}s.\n\n`.
   - **DB:** Writes `shots.videoPrompt`.
4. **Generate Keyframe Video (`single_video_generate` / `batch_video_generate`):**
   - **Trigger:** `ShotCard` / `ShotDrawer` / `ShotKanban` / `EpisodeStoryboardPage` (`generationMode !== "reference"`).
   - **Prompt / AI:** Uses `shot.videoPrompt` or fallback `buildVideoPrompt` (`video_generate` slots + `dialogues`). Calls `videoProvider.generateVideo({ firstFrame, lastFrame, prompt, duration, ratio })`.
   - **DB:** Inserts active `keyframe_video` row in `shot_assets`; sets `shots.status = "completed"`.

### Mode B: Reference Image (`reference`)
1. **Generate Reference Scene Prompts (`generate_ref_prompts`):**
   - **Trigger:** `EpisodeStoryboardPage.handleGenerateRefPrompts`.
   - **Prompt / AI:** Bound agent (`ref_image_prompts`) or `resolvePrompt("ref_image_prompts")` + `buildRefImagePromptsRequest` + `characterRelations` in **sequential batches of 8 shots** (passing previous batch tail for continuity). Outputs 1–4 pure-environment scenes (no characters).
   - **DB:** Calls `deleteAssetsByType(shot.id, "reference")`, then `insertAssetVersion` for `type: "reference"` (`sequenceInType: 0..3`, `status: "pending"`, `characters`, `meta: { sceneName }`).
2. **Generate Reference Scene Images:**
   - **Endpoints:** `batch_scene_frame` (UI batch button), `single_scene_frame` (`scene_frame_generate`), `single_ref_image_generate` (single slot regen), `single_ref_image_generate_all` (all slots of 1 shot), `batch_ref_image_generate` (defined in `storyboard/page.tsx`, unwired in JSX).
   - **Quirk:** Scene-only prompts everywhere **except** `single_ref_image_generate_all`, which unexpectedly injects character `referenceImages` + `buildCharMappingPrefix`. Also `single_ref_image_generate` & `single_ref_image_generate_all` omit `versionedUploadDir`.
   - **DB:** Inserts/patches `reference` rows in `shot_assets` (`status: "completed"`).
3. **Generate Video Prompt (`single_video_prompt` / `batch_video_prompt`):**
   - Collects all completed `reference` scene frames ordered by `sequenceInType`, builds `@图片N` index map (`1..C` character turnarounds, `C+1..C+M` scene frames), calls vision LLM (`ref_video_prompt`) or bound agent (`ref_video_prompts`), writes `shots.videoPrompt`.
4. **Generate Reference Video (`single_reference_video` / `batch_reference_video`):**
   - **Trigger:** `ShotCard` / `ShotDrawer` / `EpisodeStoryboardPage` (`generationMode === "reference"`).
   - **Prompt / AI:** Prepends `图像映射：{fullMapping}` to `shot.videoPrompt` (or vision fallback / `ref_video_generate` slots). Calls `videoProvider.generateVideo({ initialImage: sceneFramePaths[0], referenceImages: [...charRefs, ...sceneFramePaths], prompt, duration, ratio })`.
   - **DB:** Inserts active `reference_video` row in `shot_assets` (plus `meta.lastFrameUrl` if returned by Seedance).
   - **Error Bug:** `handleSingleReferenceVideo` sets `shots.status = "generating"` before validating `sceneFramePaths.length > 0`, leaving shots stuck in `"generating"` on 400 error.

---

## 4. Final Video Assembly & Multi-Episode Merge

1. **Episode / Project Assembly (`action: "video_assemble"`):**
   - **Trigger:** `EpisodePreviewPage.handleAssemble`.
   - **Path:** `generate/route.ts` (`handleVideoAssembleSync`). Selects `referenceVideoUrl` if `generationMode === "reference"`, else `keyframe_video`.
   - **FFmpeg (`src/lib/video/ffmpeg.ts` → `assembleVideo`):**
     - `concatWithTransitions`: Uses `-f concat -safe 0 -c copy` when all transitions are `"cut"`; otherwise builds `xfade` complex filter (`0.5s` overlap) and passes `-an` (drops clip audio).
     - `generateSrtFile` + `-vf subtitles=...`: Generates `.srt` from `dialogues` (`startRatio`/`endRatio` or equal split) and burns subtitles (falls back to unsubtitled output on error).
     - **Sync vs. Async Divergence:** `handleVideoAssembleSync` omits `titleCard`, `creditsCard`, and `bgmPath`, whereas async `src/lib/pipeline/video-assemble.ts` supports all three.
   - **DB:** Updates `episodes.finalVideoUrl` + `status = "completed"` (or `projects.*`).
2. **Multi-Episode Merge (`POST /api/projects/[id]/merge-episodes`):**
   - Triggered from `EpisodesPage.handleMerge`; concatenates selected episodes' `finalVideoUrl`s via `assembleVideo` (`subtitles: []`, `shotDurations: []`).

---

## 5. Prompt Registry (`src/lib/ai/prompts/registry.ts` — 16 Prompts)

| Key | Category | Active Callers & Notes |
|---|---|---|
| `script_outline` | `script` | `generate/route.ts` + `pipeline/script-outline.ts` |
| `script_generate` | `script` | `generate/route.ts` |
| `script_parse` | `script` | `generate/route.ts` (untriggered) + `pipeline/script-parse.ts` |
| `script_split` | `script` | `import/split/route.ts` + `upload-script/route.ts` |
| `character_extract` | `character` | `generate/route.ts` + `pipeline/character-extract.ts` |
| `import_character_extract` | `character` | `import/characters/route.ts` |
| `character_image` | `character` | **Unused** (`single/batch_character_image` use hardcoded `buildCharacterTurnaroundPrompt`) |
| `shot_split` | `shot` | `generate/route.ts` + `pipeline/shot-split.ts` (`start_end_frame_rules` slot omitted in `buildFullPrompt`) |
| `shot_split_keyframe_assets` | `shot` | `generate_keyframe_prompts` |
| `frame_generate_first` | `frame` | `single_frame_generate`, `batch_frame_generate`, `pipeline/frame-generate.ts` |
| `frame_generate_last` | `frame` | `single_frame_generate`, `batch_frame_generate`, `pipeline/frame-generate.ts` |
| `scene_frame_generate` | `frame` | `single_scene_frame` |
| `ref_image_prompts` | `frame` | `generate_ref_prompts` |
| `video_generate` | `video` | Fallback in `single/batch_video_generate` + `pipeline/video-generate.ts` |
| `ref_video_generate` | `video` | Fallback in `single/batch_reference_video` |
| `ref_video_prompt` | `video` | `single/batch_video_prompt` & `single/batch_reference_video` (`language_rules` slot omitted in `buildFullPrompt`) |

---

## 6. AI Provider Adapters & Known Capabilities/Gaps

| Provider | Protocol / File | Capabilities & Observed Limitations |
|---|---|---|
| **OpenAI** | `ai-sdk.ts`, `providers/openai.ts` | Text + Vision (`base64`); Image (`images.generate`). **Ignores `referenceImages` & `referenceLabels`** in `generateImage`. |
| **Gemini** | `ai-sdk.ts`, `providers/gemini.ts` | Text + Vision (`inlineData`); Image supports labeled `referenceImages` (`inlineData`). `ai-sdk.ts` ignores `baseUrl` for Gemini; `generateImage` ignores `aspectRatio`/`size`/`quality`. |
| **Kling Image** | `providers/kling-image.ts` | HS256 JWT (`ak`/`sk`), async poll (5 min). Text unsupported. **Ignores `referenceImages`, `size`, `quality`**. |
| **DashScope Image** | `providers/dashscope-image.ts` | Sync `wan`/`qwen`/`zimage` image endpoint. Text unsupported. **Ignores `referenceImages`, `quality`**. |
| **Seedance (Volces)** | `providers/seedance.ts` | Keyframe (`first_frame`+`last_frame`) & Reference (`reference_image` up to 9, `return_last_frame: true`, `generate_audio` on `seedance-2`). **Quirk:** Callers pass `initialImage` (`sceneFramePaths[0]`) + `referenceImages` (`[...charRefs, ...sceneFramePaths]`), duplicating `sceneFramePaths[0]`. |
| **UCloud Seedance** | `providers/ucloud-seedance.ts` | Modelverse `/v1/tasks/submit` (30 min poll), `720p`, `generate_audio` on `seedance-2`. Same `sceneFramePaths[0]` duplication quirk; no `lastFrameUrl`. |
| **Google Veo** | `providers/veo.ts` | Clamps duration `[4,6,8]`. Veo 3.0 drops `lastFrame`; Veo 3.1 `generateWithReferenceImages` hardcodes `durationSeconds: 8` and caps at 3 refs. |
| **Kling Video** | `providers/kling-video.ts` | `kling-v3` (`3..15s`) else `5/10s`; `image2video` for keyframe; `text2video` with `reference_image: [initialImage]` for reference (ignores extra `referenceImages`). |
| **Wan Video** | `providers/wan-video.ts` | `wan2.7` supports `first_frame`+`last_frame` & up to 9 `reference_image`s; `wan2.6`/`2.1` drop `lastFrame` and extra `referenceImages`. |
| **Bailian / Dify / Coze** | `agent-caller.ts` | Project-bound workflow overrides (`agents` + `agent_bindings`). UI exposes `Bailian` & `Coze`; `Dify` implemented in backend. |

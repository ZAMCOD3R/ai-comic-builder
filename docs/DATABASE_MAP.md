# ZAM AI Comic Builder — Database Map & Schema Reference

Complete map of the SQLite database (`data/aicomic.db`), Drizzle ORM schema (`src/lib/db/schema.ts`), connection bootstrap (`src/lib/db/index.ts`), and 54 migrations (`drizzle/0000_*.sql` → `0053_*.sql`).

---

## 1. Connection & Migration Architecture (`src/lib/db/index.ts`)

- **Engine:** `better-sqlite3` (`12.6.2`) wrapped by `drizzle-orm/better-sqlite3` (`0.45.1`).
- **Path Resolution:** `process.env.DATABASE_URL?.replace("file:", "") || "./data/aicomic.db"`. Parent directories are created recursively at runtime (`fs.mkdirSync(..., { recursive: true })`). Note: `drizzle-kit push` does **not** create `./data`, so `./data` must exist before running CLI push.
- **Runtime Pragmas:** `journal_mode = WAL`, `foreign_keys = ON`.
- **Migration Strategy (`runMigrations()`):**
  1. Ensures `__drizzle_migrations` table exists.
  2. If `__drizzle_migrations` has 0 rows, app tables exist, and `isCurrentSchemaSnapshot()` passes (`projects.user_id`, `projects.world_setting`, `episodes`, `shot_assets`, `agents`, `agents.platform`, `agent_bindings`), it baselines all `drizzle/*.sql` migration hashes without re-executing SQL.
  3. Otherwise executes `drizzle-orm/better-sqlite3/migrator`.
- **Critical Production Bug (`src/lib/db/index.ts:36–53`):** `globalForDb.sqlite` and `globalForDb.drizzleDb` are only cached when `process.env.NODE_ENV !== "production"`. Under `next start` (`NODE_ENV === "production"`), every access to the exported `db` Proxy opens a fresh uncached SQLite connection and leaks handles.

---

## 2. Entity-Relationship Overview

```text
projects (1) ──< episodes (N)
   │                ├──< episode_characters >── characters (N)
   │                ├──< scenes (N) ──< shots (N)
   │                ├──< storyboard_versions (N) ──< shots (N)
   │                └──< tasks (N)
   ├──< characters (N)
   │       ├──< character_costumes (N)
   │       └──< character_relations (A, B)
   ├──< mood_board_images (N)
   ├──< import_logs (N)
   ├──< agent_bindings (N) >── agents (1)
   └──< prompt_templates (project scope)

shots (1) ──< shot_assets (N)   [first_frame, last_frame, reference, keyframe_video, reference_video]
      ├──< dialogues (N) >── characters (1)
      ├──< shot_actions (N) >── characters (0..1)
      └──< prompt_ab_tests (N)

prompt_templates (1) ──< prompt_versions (N)
```

---

## 3. All 21 Tables (`src/lib/db/schema.ts`)

| # | Table | Primary Key | Foreign Keys & Cascades | Key Columns & Purpose |
|---|---|---|---|---|
| 1 | `projects` | `id` | — | `userId`, `title`, `idea`, `script`, `outline`, `status` (`draft\|processing\|completed`), `finalVideoUrl`, `generationMode` (`keyframe\|reference`), `useProjectPrompts`, `colorPalette`, `worldSetting`, `targetDuration`, `bgmUrl`, `createdAt`, `updatedAt` |
| 2 | `episodes` | `id` | `projectId -> projects.id` (`CASCADE`) | `title`, `sequence`, `idea`, `script`, `outline`, `status`, `generationMode`, `description`, `keywords`, `scriptHash`, `colorPalette`, `targetDuration`, `bgmUrl`, `finalVideoUrl`, `createdAt`, `updatedAt` |
| 3 | `characters` | `id` | `projectId -> projects.id` (`CASCADE`), `episodeId -> episodes.id` (`CASCADE`, nullable) | `name`, `description`, `visualHint`, `referenceImage`, `referenceImageHistory` (`"[]"`), `scope` (`main\|guest`), `performanceStyle`, `heightCm`, `bodyType` (`"average"`), `isStale` |
| 4 | `episode_characters` | `id` | `episodeId -> episodes.id` (`CASCADE`), `characterId -> characters.id` (`CASCADE`) | M:N link between episodes and characters (`UNIQUE(episode_id, character_id)` in SQL `0013`) |
| 5 | `storyboard_versions` | `id` | `projectId -> projects.id` (`CASCADE`), `episodeId -> episodes.id` (`CASCADE`, nullable) | `label` (e.g. `20261207-V1`), `versionNum`, `createdAt` |
| 6 | `scenes` | `id` | `episodeId -> episodes.id` (`CASCADE`), `projectId -> projects.id` (`CASCADE`) | `title`, `description`, `lighting`, `colorPalette`, `sequence`, `createdAt` |
| 7 | `shots` | `id` | `projectId -> projects.id` (`CASCADE`), `episodeId -> episodes.id` (`CASCADE`), `versionId -> storyboard_versions.id` (`CASCADE`), `sceneId -> scenes.id` (`SET NULL` in SQL `0027`) | `sequence`, `prompt`, `motionScript`, `cameraDirection`, `duration` (`10`), `videoScript`, `videoPrompt`, `transitionIn`/`Out` (`"cut"`), `compositionGuide`, `focalPoint`, `depthOfField`, `soundDesign`, `musicCue`, `costumeOverrides`, `isStale`, `status` (`pending\|generating\|completed\|failed`) |
| 8 | `shot_assets` | `id` | `shotId -> shots.id` (`CASCADE`) | `type` (`first_frame\|last_frame\|reference\|keyframe_video\|reference_video`), `sequenceInType`, `assetVersion`, `isActive`, `prompt`, `fileUrl`, `status`, `characters` (JSON), `modelProvider`, `modelId`, `meta` (JSON), `createdAt`, `updatedAt` |
| 9 | `dialogues` | `id` | `shotId -> shots.id` (`CASCADE`), `characterId -> characters.id` (`CASCADE`) | `text`, `audioUrl`, `sequence`, `startRatio`, `endRatio` |
| 10 | `import_logs` | `id` | `projectId -> projects.id` (`CASCADE`) | `step`, `status` (`running\|done\|error`), `message`, `metadata` (`json`), `createdAt` |
| 11 | `prompt_templates` | `id` | — (`projectId` nullable, no FK) | `userId`, `promptKey`, `slotKey` (null = full prompt), `scope` (`global\|project`), `projectId`, `content`, `createdAt`, `updatedAt` |
| 12 | `prompt_versions` | `id` | `templateId -> prompt_templates.id` (`CASCADE`) | `content`, `createdAt` (archived snapshots prior to edits/restores) |
| 13 | `prompt_presets` | `id` | — | `name`, `userId`, `promptKey`, `slots` (`json`), `createdAt` |
| 14 | `character_relations` | `id` | `projectId -> projects.id` (`CASCADE`), `characterAId -> characters.id` (`CASCADE`), `characterBId -> characters.id` (`CASCADE`) | `relationType` (`"neutral"`), `description`, `createdAt` |
| 15 | `character_costumes` | `id` | `characterId -> characters.id` (`CASCADE`) | `name` (`"default"`), `description`, `referenceImage`, `createdAt` |
| 16 | `mood_board_images` | `id` | `projectId -> projects.id` (`CASCADE`) | `imageUrl`, `annotation`, `extractedStyle`, `createdAt` |
| 17 | `shot_actions` | `id` | `shotId -> shots.id` (`CASCADE`), `characterId -> characters.id` (`SET NULL` in SQL `0046`) | `bodyPart` (`"full_body"`), `motion`, `startTime`, `endTime`, `intensity` (`"normal"`), `createdAt` |
| 18 | `prompt_ab_tests` | `id` | `shotId -> shots.id` (`CASCADE` in SQL `0047`) | `promptKey`, `variantA`, `variantB`, `resultAUrl`, `resultBUrl`, `preferred`, `createdAt` |
| 19 | `tasks` | `id` | `projectId -> projects.id` (`CASCADE`, nullable), `episodeId -> episodes.id` (`CASCADE`, nullable) | `type` (8 task types), `status` (`pending\|running\|completed\|failed`), `payload` (`json`), `result` (`json`), `error`, `retries`, `maxRetries` (`3`), `createdAt`, `scheduledAt` |
| 20 | `agents` | `id` | — | `userId`, `name`, `category` (9 categories), `platform` (`bailian\|dify\|coze`), `appId`, `apiKey` (plaintext!), `description`, `createdAt`, `updatedAt` |
| 21 | `agent_bindings` | `id` | `projectId -> projects.id` (`CASCADE`), `agentId -> agents.id` (`SET NULL`, nullable) | `category` (9 categories); `UNIQUE(project_id, category)` in SQL `0052` |

---

## 4. `shot_assets` Versioning State Machine (`src/lib/shot-asset-utils.ts`)

Introduced in migration `0050` (replacing flat columns dropped in `0051`):
- **Mode Isolation:** Keyframe assets (`first_frame`, `last_frame`, `keyframe_video`) and Reference assets (`reference`, `reference_video`) live in separate `type` rows on the same `shot_id` and never overwrite each other.
- **Slot Indexing:** `sequenceInType` is `0` for `first_frame`, `last_frame`, `keyframe_video`, `reference_video`, and `0..3` for `reference` (multiple scene reference frames per shot).
- **Version Insertion (`insertAssetVersion`):** Queries `(shotId, type, sequenceInType)`, flips `isActive = 1` → `0`, inserts new row with `assetVersion = max + 1` and `isActive = 1`, inheriting `characters` and `meta` if omitted.
- **Activation (`activateAssetVersion`):** Deactivates current `isActive = 1` row in the slot and flips target historical `assetId` to `isActive = 1`.

---

## 5. Migration Timeline (`drizzle/0000` → `0053`)

- `0000`: Initial 5 tables (`projects`, `characters`, `shots`, `dialogues`, `tasks`).
- `0001–0009`: Multi-user `user_id`, `generation_mode`, legacy shot frame/video columns, `storyboard_versions` (V1 backfill), `characters.visual_hint`.
- `0010–0013`: Multi-episode model (`episodes`, `episode_characters`, `import_logs`, `characters.scope`).
- `0014–0015`: `prompt_templates`, `prompt_versions`, `prompt_presets`, `projects.use_project_prompts`.
- `0016–0049`: Shot transitions, dialogue ratios, staleness (`is_stale`, `script_hash`), outlines, `character_relations`, `scenes`, cinematography/audio metadata, `character_costumes`, `mood_board_images`, `shot_actions`, `prompt_ab_tests`, `reference_image_history`.
- `0050–0051`: Unified `shot_assets` migration + removal of 9 flat legacy `shots` columns.
- `0052–0053`: External `agents` + `agent_bindings` + `platform` column.

---

## 6. Schema Drift, Bugs & Security Findings

1. **Schema vs. SQL Drift (`src/lib/db/schema.ts`):**
   - `dialogues.startRatio`/`endRatio` and `shotActions.startTime`/`endTime` are typed `text` in `schema.ts` vs `REAL` in SQL migrations `0018/0019/0046`.
   - `schema.ts` omits FKs for `shots.sceneId`, `shotActions.characterId`, `promptAbTests.shotId` and omits `UNIQUE` constraints on `episode_characters` and `agent_bindings`.
2. **Broken Legacy Upload Endpoint (`src/app/api/projects/[id]/shots/[shotId]/upload/route.ts`):** Attempts `db.update(shots).set({ [field]: filepath })` on `firstFrame`, `lastFrame`, and `sceneRefFrame` — columns dropped in `0051`.
3. **`tasks.scheduledAt` Unit Mismatch (`src/lib/task-queue/queue.ts:44`):** Compares `scheduledAt <= now.getTime()` (ms) against Drizzle timestamp integers stored in seconds, causing future tasks to run immediately. Also crashed `"running"` tasks are never recovered on restart.
4. **Missing Ownership Guards:**
   - `GET/PUT /api/projects/[id]/agent-bindings` has zero `assertProjectOwnership` check.
   - `POST /api/prompt-presets/[presetId]/apply` checks preset `userId` but not `projectId` ownership when `scope === "project"`.
   - `POST /api/projects/[id]/generate` checks `projectId` ownership once, then queries `shotId`/`characterId`/`episodeId` without verifying they belong to `projectId`.
   - Missing `x-user-id` resolves to `""` and shares the `userId = ""` bucket across routes.
5. **Plaintext Secrets:** `agents.apiKey` is stored unencrypted and returned verbatim by `GET /api/agents`, `POST /api/agents`, and `PATCH /api/agents/[id]`.
6. **Staleness Never Cleared:** `markDownstreamStale` sets `isStale = 1` when `script` is patched, but `clearStale` is never invoked anywhere in the codebase.

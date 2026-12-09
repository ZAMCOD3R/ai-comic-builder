# Performance Report — ZAM AI Comic Builder

**Date:** 2026-12-07  
**Runtime Measured:** Node.js (`v24.22.1`), `better-sqlite3` (WAL mode), Next.js `16.1.6` (`pnpm start`), FFmpeg `9.0.2`

---

## 1. Database Query & Index Optimization

### 1.1 Findings Before Optimization
Inspection of `d:\Project_Comi\data\aicomic.db` (`inspect_db.mjs`) revealed **zero explicit secondary indexes** (`Indexes: []`) across all application tables. Hot queries executed full-table `SCAN` plus `USE TEMP B-TREE` sorts, and episode/shot list endpoints queried `dialogues` one shot at a time (`N+1`).

### 1.2 Optimizations Applied
1. **14 Performance Indexes (`src/lib/db/index.ts` — `ensurePerformanceIndexes`):**
   Applied idempotently on DB initialization and migration completion:
   - `idx_projects_user_created` on `projects(user_id, created_at)`
   - `idx_episodes_project_seq` on `episodes(project_id, sequence)`
   - `idx_characters_project_ep` on `characters(project_id, episode_id)`
   - `idx_episode_characters_ep` on `episode_characters(episode_id, character_id)`
   - `idx_scenes_ep_seq` on `scenes(episode_id, sequence)`
   - `idx_storyboard_versions_scope` on `storyboard_versions(project_id, episode_id, version_num)`
   - `idx_shots_scope_seq` on `shots(project_id, episode_id, version_id, sequence)`
   - `idx_shot_assets_lookup` on `shot_assets(shot_id, type, is_active, asset_version)`
   - `idx_dialogues_shot_seq` on `dialogues(shot_id, sequence)`
   - `idx_tasks_status_sched` on `tasks(status, scheduled_at, created_at)`
   - `idx_tasks_project` on `tasks(project_id, created_at)`
   - `idx_agents_user` on `agents(user_id, category)`
   - `idx_agent_bindings_proj` on `agent_bindings(project_id, category)`
   - `idx_prompt_templates_lookup` on `prompt_templates(user_id, prompt_key, scope, project_id)`
2. **N+1 Dialogue Query Elimination:**
   - Replaced per-shot dialogue `SELECT` loops with a single batched `inArray(dialogues.shotId, shotIds)` fetch in both `src/app/api/projects/[id]/episodes/[episodeId]/route.ts` and `src/app/api/projects/[id]/shots/route.ts` (`GET`), alongside existing batch asset loading (`loadShotAssetsBatch`).
3. **Scoped Prompt Resolution (`src/lib/ai/prompts/resolver.ts`):**
   - `shouldUseProjectOverrides(projectId)` short-circuits project override lookup when `useProjectPrompts !== 1`.
4. **Bounded Concurrency & Async Queueing:**
   - Batch generation paths enforce bounded concurrency (`limit = 3`) in `src/app/api/projects/[id]/generate/route.ts` to prevent provider rate-limit storms and event-loop starvation.
   - Video assembly (`video_assemble`, `async: true`) runs asynchronously via SQLite `tasks` + `TaskWorker` (`2000 ms` poll interval), freeing HTTP handlers from blocking during FFmpeg transcoding.
5. **Streaming Range Support (`/api/uploads/[...path]`):**
   - Serves media with `fs.createReadStream`, `HEAD`, and HTTP `206 Partial Content` / `416` byte-range responses (`Cache-Control: private, max-age=0, must-revalidate`) rather than buffering full videos in RAM.

---

## 2. Measured Performance Results

| Benchmark / Metric | Unindexed / Before | Indexed / After | Result |
|---|---|---|---|
| `EXPLAIN QUERY PLAN` (`shots` by project/ep/version/seq) | `SCAN` + `USE TEMP B-TREE` | `SEARCH shots USING INDEX idx_shots_scope_seq (project_id=? AND episode_id=? AND version_id=?)` | Index scan, no temp B-tree |
| `EXPLAIN QUERY PLAN` (`shot_assets` active asset lookup) | `SCAN` | `SEARCH shot_assets USING INDEX idx_shot_assets_lookup (shot_id=? AND type=? AND is_active=?)` | Index scan |
| Synthetic 5,000-row Shots Lookup (`200` queries, `node:test`) | `77.38 ms` | `29.84 ms` | **`2.59x` faster** (`-61.4%` latency) |
| Production Build (`DISABLE_STANDALONE=1 pnpm build`) | — | `70s` compile, `334.9ms` static gen (`11/11`) | Exit `0` |
| Production Cold Boot (`next start` + migrations + worker) | — | `2.0s` (`✓ Ready in 2s`) | Clean startup |
| End-to-End Mocked FFmpeg Video Assembly (`2` shots + BGM + SRT burn + title card) | — | Completed in async worker (`<13.5s` E2E test incl. HTTP/ZIP/DB verify) | Valid `3.02s` H.264/AAC MP4 (`58,541B`) |

---

## 3. Remaining Scalability Notes
- In-process `TaskWorker` polling (`2000 ms`) and `activeRenders` render-lock (`Set<string>` in `assembly-service.ts`) assume a **single Node.js server process** against a local SQLite WAL file. Multi-replica horizontal scaling would require migrating from SQLite to PostgreSQL + external job queue (BullMQ/Redis) and shared object storage (S3/R2).

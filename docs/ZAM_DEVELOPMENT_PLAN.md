# ZAM AI Comic Builder — Development Plan (Phase 4 & Beyond)

Ordered implementation roadmap following the **Vibe Coding workflow** (`vibe-research` → `vibe-prd` → `vibe-techdesign` → `vibe-change` / `vibe-build` → `vibe-review` → `vibe-verify`), preserving the existing Apache-2.0 `AIComicBuilder` architecture while stabilizing blockers before adding custom ZAM features.

> **Gate:** Phase 3 is analysis and planning only. **Do not begin Phase 4 edits until the user explicitly approves this blueprint.**

---

## Guiding Principles
1. Preserve working upstream architecture, routes, and `shot_assets` versioning model.
2. Fix runtime blockers, data-corruption bugs, and security/IDOR gaps before UI polish or new features.
3. Keep all 4 locales (`zh`, `en`, `ja`, `ko`) in parity (`messages/*.json`).
4. Gate any live paid AI test on explicit user approval and API key configuration.

---

## Recommended Execution Order

### Phase 4A — Critical Runtime, Security & Data-Integrity Blockers (Must Fix First)
Targeted, minimal-diff fixes (`vibe-change` / `vibe-debug`) for defects that crash or corrupt data:
1. **Production SQLite Connection Leak (`src/lib/db/index.ts`):** Cache `globalForDb.sqlite` and `globalForDb.drizzleDb` unconditionally (remove `NODE_ENV !== "production"` guard) so `pnpm start` / Docker deployments do not leak file handles.
2. **Broken Shot Frame Upload (`src/app/api/projects/[id]/shots/[shotId]/upload/route.ts`):** Update `firstFrame`, `lastFrame`, and `sceneRefFrame` uploads to write via `insertAssetVersion` into `shot_assets` instead of dropped `shots` columns from migration `0051`.
3. **Broken `ShotDrawer` Frame Prompt Save (`src/components/editor/shot-drawer.tsx`):** Route `startFrameDesc` / `endFrameDesc` edits through `PUT /api/projects/[id]/shots/[shotId]/assets` (matching `ShotCard`) instead of `PATCH .../shots/[shotId]`.
4. **Access Control & Ownership Hardening:**
   - Reject missing/empty `x-user-id` (`401`) on user-scoped endpoints instead of sharing `userId = ""`.
   - Add `assertProjectOwnership` to `GET/PUT /api/projects/[id]/agent-bindings` and `POST /api/prompt-presets/[presetId]/apply` (`scope === "project"`).
   - Verify `shot.projectId === projectId`, `character.projectId === projectId`, and `episode.projectId === projectId` inside `generate/route.ts`.
   - Mask `agents.apiKey` in `GET/POST/PATCH /api/agents` responses and add basic URL validation (`http`/`https`, block loopback/private SSRF ranges) in `/api/models/list`.
5. **Media Streaming & Path Safety (`src/app/api/uploads/[...path]/route.ts`):** Add `path.sep` boundary check on resolved paths and support HTTP `Range` (`206 Partial Content`) streaming for `.mp4`/`.webm` scrubbing without `readFileSync` OOM.
6. **State / Error Bugs in Generation & Preview:**
   - Fix `EpisodePreviewPage` dropping `episodeId` when `?versionId=` is set.
   - Fix `handleSingleReferenceVideo` setting `shots.status = "generating"` before checking `sceneFramePaths.length > 0`.
   - Respect `projects.useProjectPrompts` inside `src/lib/ai/prompts/resolver.ts`.
   - Fix `VersionCompare` (`getShotsForVersion` fetching version-specific shots + `uploadUrl()` image src).

### Phase 4B — FFmpeg & Pipeline Consistency Fixes
1. **FFmpeg Engine (`src/lib/video/ffmpeg.ts`):**
   - Exclude `titleCard`/`creditsCard` durations from `generateSrtFile` shot index mapping and account for `xfade` overlap / missing shots.
   - Normalize Windows backslashes to `/` in concat list files.
   - Preserve audio tracks across transitions (`acrossfade` or conditional audio muxing instead of unconditional `-an` + `-map 1:a` overwrite).
2. **Pipeline Consistency (`generate/route.ts` vs `src/lib/ai/*`):**
   - Fix duplicate `sceneFramePaths[0]` passed as both `initialImage` and last element of `referenceImages` in reference video calls (`SeedanceProvider`, `UCloudSeedanceProvider`).
   - Route `single_character_image` / `batch_character_image` through `resolvePrompt("character_image")` so user template edits apply.
   - Align `single_ref_image_generate_all` (scene-only vs character refs) and pass `versionedUploadDir` consistently.
   - Clear `shots.isStale` / `characters.isStale` (`clearStale`) after regeneration.

### Phase 4C — Non-AI Usability, i18n, Accessibility & Lint Cleanup
1. **Complete Non-AI Manual Workflows:**
   - Make empty `Generated Script` directly editable (`<textarea>`), add manual `"Add Character"` (`POST /api/projects/[id]/characters`) and manual `"Add Shot"` (`POST /api/projects/[id]/shots`) so creators can build or tweak comics without AI calls.
2. **Fix i18n & Locale Navigation:**
   - Replace unprefixed `next/link` imports in `(dashboard)/layout.tsx` and `settings/page.tsx` with `next-intl` navigation helpers (`@/i18n/routing` `Link`) so `/en`, `/ja`, `/ko` are never lost.
   - Extract all hardcoded Chinese/English strings (`项目提示词`, `生成首尾帧提示词`, `百炼 (图片/视频)`, `无视频`, `import/page.tsx` logs, `ai-optimize-button.tsx`, `prompt-templates/*`) into all 4 `messages/*.json` files and add missing `project.generatingOutlineFirst` to `en/ja/ko.json`.
   - Fix pluralization (`1 episode`, `New Episode` modal `"Title *"` label, Project Characters episode count).
3. **UI/UX, A11y & Lint Fixes:**
   - Disable `Parse Characters`, `Generate Shots`, and `Assemble Final Video` with helpful tooltips when prerequisites are empty.
   - Fix nested interactive elements (`<button>` inside `<button>` / `<a>`), add `aria-label`s to icon buttons, add `<main>` on Episodes, fix Dashboard Language dropdown z-index/overlap and `/settings/prompts` responsive `Save` button clipping, and set `accept=".txt,.docx,.pdf,.md,.markdown"` on Import file input.
   - Fix `EpisodeStoryboardPage` hook order (`useMemo` before `if (!project) return null`) and resolve the 18 ESLint errors so `pnpm lint` exits `0`.

### Phase 4D — Paid AI End-to-End Verification Gate (Requires User API Keys & Approval)
Once Phase 4A–4C are solid and user provides/authorizes test API keys:
- Exercise **Keyframe Mode** (`idea` → `outline` → `script` → `character_extract` → `4-view turnaround` → `shot_split` → `keyframe_prompts` → `first/last frames` → `video_prompt` → `keyframe_video` → `video_assemble`).
- Exercise **Reference Image Mode** (`generate_ref_prompts` → `batch_scene_frame` → `video_prompt` → `reference_video` → `video_assemble`).
- Exercise **4-Step Novel Import** (`.txt`/`.docx`/`.pdf`) and **Multi-Episode Merge**.

### Phase 5 — Dormant Features & Custom ZAM Enhancements (via `vibe-prd`)
After baseline parity & AI verification pass, define scoped PRDs (`vibe-prd` → `vibe-techdesign`) for:
1. Unifying `generate/route.ts` with dormant `src/lib/pipeline/*` features (`scenes`, `character_costumes`, `titleCard`/`creditsCard`/`bgmUrl`, `continuity-check`, `emotion-analysis` + `EmotionCurve`, `mood-board`, and optional background job queue execution with task recovery).
2. Custom **ZAM AI Comic Builder** differentiators requested by the user.

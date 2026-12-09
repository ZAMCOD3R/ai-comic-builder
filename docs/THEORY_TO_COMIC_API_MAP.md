# Theory-to-Comic API Map (`Phase 6B + 6C`)

All endpoints enforce user authentication (`401` on missing `x-user-id`), project ownership (`assertProjectOwnership` -> `404`), schema validation (`400`), and stage/gate preconditions (`409` on unmet approval gates).

## 1. Existing Endpoints Extended
- `POST /api/projects`: Accepts optional `creationMode` (`"storyboard" | "theory_to_comic"`, defaults to `"storyboard"`).
- `GET /api/projects/[id]/characters`: Includes new Character Bible, role, universe, faction, aliases, approval status, and `character_assets` summary.
- `POST /api/projects/[id]/characters`: Accepts full manual Character Bible fields (`role`, `universeName`, `faction`, `aliases`, `bible`, `visualProfile`).
- `PATCH /api/projects/[id]/characters/[characterId]`: Updates narrative/bible vs visual identity fields cleanly; narrative-only updates do not delete or invalidate approved face assets unless visual identity is explicitly edited.
- `POST /api/projects/[id]/characters/[characterId]/upload`: Validates uploaded image, creates a new versioned `character_assets` row (`view_type: 'manual_upload'`), and syncs `characters.referenceImageHistory` cleanly without auto-approving until explicit selection.

## 2. Theory & Story Foundation Endpoints (`/api/projects/[id]/theory/...`)
- `GET /api/projects/[id]/theory`: Returns full Theory-to-Comic project state: `project`, `workflow`, `theory`, `latestAnalysis`, `storyVersions`, `activeApprovedStory`, plus image capabilities metadata.
- `PUT /api/projects/[id]/theory`: Creates or updates `theory_inputs` draft (title, rawTheory, genre, tone, visualStyle, storyLength, universeNotes, characterNotes, additionalInstructions); updates `raw_theory_hash` cleanly without overwriting AI analysis or approved story.
- `POST /api/projects/[id]/theory/analyze`: Runs Theory Intelligence Engine (`modelConfig.text`) with strict JSON validation, distinguishing `userFacts` vs `aiSuggestions` and preserving distinct universes; saves `theory_analyses`.
- `POST /api/projects/[id]/theory/story`: Generates or selectively regenerates (`section` optional) `story_foundations` from the latest analysis + user theory. Partial regeneration preserves unrelated sections; saving edits creates/updates draft versions without clobbering approved versions silently.
- `PATCH /api/projects/[id]/theory/story`: Edits story sections (`logline`, `premise`, `synopsis`, `storyWorld`, `centralConflict`, `characterMotivations`, `storyStructure`, `plotBeats`, `emotionalArc`, `visualDirection`, `issueOutline`) or restores a prior version (`restoreVersionId`). Editing an approved story records `editedAfterApproval = 1` and flags dependent characters as stale (`isStale = 1`) without deleting references.
- `POST /api/projects/[id]/theory/story/approve`: Explicitly approves a `story_foundations` version (`status = 'approved'`), updates `projects.approved_story_version_id`, and unlocks `character_bible` stage (`Approve Story & Continue`).

## 3. Character Bible & Sheet Studio Endpoints
- `GET /api/projects/[id]/characters/sheets`: Returns all project characters with their `character_assets` version histories, `character_relations`, `character_costumes`, and workflow gate readiness (`Ready for Comic Planning`).
- `POST /api/projects/[id]/characters/extract-from-story`: Extracts characters and relationships strictly from `projects.approved_story_version_id` + `theory_inputs.raw_theory` (`409` if story is not approved). Compares aliases/universes against existing characters to prevent duplicates and returns uncertain matches (`reconciliationCandidates`) for user resolution.
- `POST /api/projects/[id]/characters/reconcile`: Applies user merge/create-separate decisions for ambiguous character matches or AU variants (linking distinct AU records in `character_relations`).
- `POST /api/projects/[id]/characters/[characterId]/assets`: Triggers Character Sheet view generation (`viewType`: `master_portrait`, `full_body_front`, `full_body_side`, `full_body_back`, `three_quarter`, `face_closeup`, `expression_sheet`, `costume_ref`, `action_pose`, or `generate_full_sheet`), checks `getImageModelCapabilities`, passes approved master ref when supported, and optionally composes `composite_sheet` via FFmpeg.
- `POST /api/projects/[id]/characters/[characterId]/assets/[assetId]/activate`: Restores/sets a generated or uploaded `character_assets` row as active (and optionally master reference), syncing `characters.referenceImage`.
- `POST /api/projects/[id]/characters/[characterId]/approve`: Explicitly approves a specific completed master `character_assets` version (`400` if asset missing/failed), marking the character `'approved'` and updating `projects.theory_workflow_stage` when all required characters are approved (`'ready_for_comic_planning'`).

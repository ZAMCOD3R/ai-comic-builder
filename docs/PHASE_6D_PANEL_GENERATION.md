# Phase 6D — Character-Conditioned Panel Generation & Visual QC

## Architecture & Consistency Controls

- **Service Module:** [panel-generator.ts](file:///d:/Project_Comi/src/lib/comic/panel-generator.ts)
- **API Endpoints:**
  - [panels/[panelId]/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/panels/[panelId]/route.ts)
  - [generate-batch/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/generate-batch/route.ts)
  - [cover/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/cover/route.ts)

## Key Capabilities

1. **Master Character Reference Conditioning:**
   - Resolves `panel.characterIds` -> `characters.approvedAssetId` (`character_assets`) and optional `costumeOverridesJson` (`character_costumes`).
   - Checks `getImageModelCapabilities(protocol, modelId)` before attaching `referenceImages` and `referenceLabels`, automatically falling back to rich canonical text prompts (`Approved Character Canon`) on text-only image protocols.
   - Chooses aspect ratio (`16:9`, `4:3`, `9:16`, `3:4`, `1:1`) dynamically from the target panel's slot geometry in the page layout.
   - Enforces pure-illustration prompting (`IMPORTANT: Render pure comic artwork ONLY without speech bubbles, captions, or embedded dialogue text`) so lettering remains crisp vector overlays.
2. **Versioned Artwork & Non-Destructive Regeneration:**
   - Every AI generation (`sourceType: "generated"`) or user upload (`sourceType: "uploaded"` validated by `validateImageUpload`) writes a new `comic_panel_assets` row with incremented `assetVersion`, sets `isActive = 1`, and updates `comic_panels.activeAssetId`.
   - Regenerating one panel does not disturb sibling panels; failing upstream calls (`502`) preserve existing active/approved assets cleanly.
   - Users can restore any prior version (`activateAssetId`) or lock a frame (`approve: true` -> `isApproved = 1`, `status = "approved"`).
3. **Bounded Batch Worker Pool (`limit = 2`):**
   - `POST /generate-batch` supports full-issue, single-page (`pageId`), or missing-only (`onlyMissing: true`) batch generation using a 2-worker async queue, returning per-panel `{ ok, assetId, qualityStatus, error }` summaries.
4. **Automated Visual Quality Control (`evaluatePanelQuality`):**
   - Checks file existence, non-empty size (`>= 100` bytes), real FFprobe stream decoding (`width`, `height`), slot aspect-ratio drift (`ratioDrift > 2.4`), referenced `characterIds` integrity, and `detectTextCollisions()` warnings, storing structured results in `qualityStatus` (`passed | needs_review | failed`) and `qualityNotes`.

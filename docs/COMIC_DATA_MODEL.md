# Comic Production Data Model (Migration 0055)

Applied cleanly via additive SQLite migration [0055_add_comic_studio.sql](file:///d:/Project_Comi/drizzle/0055_add_comic_studio.sql), Drizzle schema [schema.ts](file:///d:/Project_Comi/src/lib/db/schema.ts), and 7 performance indexes in [index.ts](file:///d:/Project_Comi/src/lib/db/index.ts).

## Tables (`7`)

| Table | Primary Key | Foreign Keys | Key Columns |
| :--- | :--- | :--- | :--- |
| `comic_issues` | `id` | `projects.id` (cascade), optional `storyVersionId` | `title`, `seriesTitle`, `issueNumber`, `targetPageCount`, `readingDirection` (`ltr`/`rtl`), `dimensionPreset`, `pageWidth`, `pageHeight`, `visualStyle`, `status`, `planApprovedAt`, `includeCover`, `includeCredits`, `creditsText` |
| `comic_pages` | `id` | `comic_issues.id`, `projects.id` (cascade) | `pageNumber`, `pageType`, `title`, `purpose`, `beatSummary`, `pacing`, `layoutId`, `gutterPx`, `borderPx`, `backgroundColor`, `renderedImageUrl`, `status` |
| `comic_panels` | `id` | `comic_pages.id`, `comic_issues.id`, `projects.id` (cascade) | `panelOrder`, `description`, `cameraFraming`, `cameraAngle`, `characterIds` (JSON), `costumeOverridesJson`, `continuityNotes`, `prompt`, `activeAssetId`, `cropX`, `cropY`, `cropScale`, `qualityStatus`, `qualityNotes`, `status` |
| `comic_panel_assets` | `id` | `comic_panels.id`, `comic_pages.id`, `comic_issues.id`, `projects.id` (cascade) | `assetVersion`, `isActive`, `isApproved`, `status`, `prompt`, `fileUrl`, `sourceType` (`generated`/`uploaded`/`mocked`), `modelProvider`, `modelId`, `referenceAssetIds` (JSON), `meta` (JSON) |
| `comic_text_objects` | `id` | `comic_pages.id`, `comic_issues.id`, `projects.id` (cascade), nullable `panelId` | `type` (7 bubble/box/SFX kinds), `speakerCharacterId`, `speakerName`, `content`, `x`, `y`, `width`, `height`, `fontFamily`, `fontSize`, `textAlign`, `bgColor`, `borderColor`, `textColor`, `tailDirection`, `layerOrder`, `readingOrder` |
| `comic_covers` | `id` | `comic_issues.id`, `projects.id` (cascade) | `versionNum`, `titleText`, `subtitleText`, `issueBadgeText`, `characterIds` (JSON), `prompt`, `artworkUrl`, `renderedCoverUrl`, `sourceType`, `typographyJson`, `isActive`, `isApproved` |
| `comic_export_jobs` | `id` | `comic_issues.id`, `projects.id` (cascade) | `format` (`pdf`/`png_zip`/`jpg_zip`/`full_zip`/`single_png`), `resolutionPreset`, `includeCover`, `includeCredits`, `status`, `progress`, `totalPages`, `completedPages`, `fileUrl`, `fileSizeBytes`, `error` |

## Indexes (`7`)
- `idx_comic_issues_proj` on `comic_issues(project_id, created_at)`
- `idx_comic_pages_issue` on `comic_pages(issue_id, page_number)`
- `idx_comic_panels_page` on `comic_panels(page_id, panel_order)`
- `idx_comic_panel_assets_lookup` on `comic_panel_assets(panel_id, is_active, asset_version)`
- `idx_comic_text_objects_page` on `comic_text_objects(page_id, layer_order)`
- `idx_comic_covers_issue` on `comic_covers(issue_id, is_active)`
- `idx_comic_exports_issue` on `comic_export_jobs(issue_id, created_at)`

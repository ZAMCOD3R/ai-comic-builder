# Phase 6E — Interactive Comic Editor & Cover Studio

## Frontend Architecture

- **Issues Hub Page:** [comics/page.tsx](file:///d:/Project_Comi/src/app/[locale]/project/[id]/comics/page.tsx) & [comic-issues-hub.tsx](file:///d:/Project_Comi/src/components/comic/comic-issues-hub.tsx)
- **Studio Workspace Route:** [comics/[issueId]/page.tsx](file:///d:/Project_Comi/src/app/[locale]/project/[id]/comics/[issueId]/page.tsx) & [comic-studio.tsx](file:///d:/Project_Comi/src/components/comic/comic-studio.tsx)
- **Subcomponents:**
  - [comic-planner-view.tsx](file:///d:/Project_Comi/src/components/comic/comic-planner-view.tsx) — Page plan generation, per-page beat/pacing/type editing, reorder/delete, Plan Approval, and AI panel breakdown.
  - [comic-editor-canvas.tsx](file:///d:/Project_Comi/src/components/comic/comic-editor-canvas.tsx) — Page rail (`Add`, `Duplicate`, `Move Up/Down`, `Delete`), zoom controls (`30%`–`120%`), bounded 20-step **Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z` + toolbar buttons), LTR/RTL quick toggle, `+ Speech / Thought / Narration / SFX` buttons, batch page generation, server PNG proof button, live SVG stage (`buildComicPageSvg`), interactive panel selection, pointer-captured bubble dragging, and collision alerts.
  - [comic-properties-panel.tsx](file:///d:/Project_Comi/src/components/comic/comic-properties-panel.tsx) — Mode-aware 3-tab inspector (`Layout`, `Panel`, `Lettering`) covering all 10 templates, gutter/border/background sliders, panel prompt/framing/angle/characters/crop sliders, custom panel upload, visual QC check, version history restore, approval badge, and rich Unicode lettering customization.
  - [comic-cover-studio.tsx](file:///d:/Project_Comi/src/components/comic/comic-cover-studio.tsx) — Live SVG cover preview (`buildComicCoverSvg`), AI cover artwork generation conditioned on featured approved characters, custom cover upload, masthead typography presets (`impact_bold`, `classic_serif`, `cyber_sans` + `top_banner`, `cinematic_center`, `bottom_dramatic`), version activation, and cover approval (`isApproved = 1`).
  - [comic-export-panel.tsx](file:///d:/Project_Comi/src/components/comic/comic-export-panel.tsx) — Format selection, resolution presets, cover/credits toggles, and downloadable artifact history.

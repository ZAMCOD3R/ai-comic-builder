# End-to-End Comic Generation Pipeline (Theory to Export)

```mermaid
flowchart LR
  A["Theory Studio (/theory)"] --> B["Story Foundation (/theory/story) + Approval"]
  B --> C["Character Studio (/theory/characters) + Sheet Approval"]
  C --> D["Comic Issues Hub (/comics)"]
  D --> E["AI Page Plan -> Plan Approval"]
  E --> F["Page-by-Page Panel & Dialogue Breakdown"]
  F --> G["Panel Artwork Generation (Master Refs + QC + Versions)"]
  G --> H["Interactive Canvas Editor (Drag Bubbles + 10 Layouts + LTR/RTL + Undo)"]
  H --> I["Cover Studio (AI/Upload + Typography + Approval)"]
  I --> J["Export Engine (PDF / PNG ZIP / JPG ZIP / Full ZIP / Single PNG)"]
```

## Non-Destructive Edit Guarantees

- **Layout Changes vs Panel Art:** Changing `comic_pages.layoutId`, `gutterPx`, `borderPx`, `backgroundColor`, or `comic_issues.readingDirection` updates layout geometry cleanly without modifying `comic_panels.activeAssetId` or deleting any rows in `comic_panel_assets`.
- **Independent Lettering Layer:** Editing, adding, styling, dragging, or deleting entries in `comic_text_objects` only updates the vector SVG lettering layer; panel raster images do not need regeneration to change dialogue language or bubble layout.
- **Original Video Pipeline Isolation:** Existing `episodes`, `scenes`, `shots`, `shot_assets`, FFmpeg video assembly, and `/api/projects/[id]/generate` workflows remain completely untouched and verified regression-free.

# Phase 6D — Comic Page Layout, SVG Composition & Unicode Lettering System

## Browser + Server Shared Modules

All layout and SVG generation code is strictly browser-safe (zero Node `fs` or DB imports) so the interactive React editor and the server export rasterizer produce identical results:

- [types.ts](file:///d:/Project_Comi/src/lib/comic/types.ts)
- [layouts.ts](file:///d:/Project_Comi/src/lib/comic/layouts.ts)
- [svg-renderer.ts](file:///d:/Project_Comi/src/lib/comic/svg-renderer.ts)

## Layout Templates (`COMIC_LAYOUT_TEMPLATES`)

10 configurable non-destructive templates mapping normalized panel boxes into gutter-aware pixel rectangles (`resolvePagePanelRects`):
1. `splash_1` — Full-Page Splash (1 slot)
2. `two_horizontal` — Two Widescreen Tiers (2 slots)
3. `three_horizontal` — Three Horizontal Tiers (3 slots)
4. `vertical_strips_3` — Three Vertical Columns (3 slots)
5. `hero_left_3` — Hero Left + 2 Supporting Right (3 slots)
6. `grid_4` — Classic 2×2 Grid (4 slots)
7. `cinematic_top_4` — Widescreen Opener + 3 Tiers (4 slots)
8. `action_asymmetric_4` — Dynamic Offset Stagger (4 slots)
9. `grid_6` — Classic 6-Panel 2×3 Grid (6 slots)
10. `spread_6` — Dramatic Top Focus + 5-Panel Flow (6 slots)

- **Reading Direction (`ltr` vs `rtl`):** Setting `readingDirection: "rtl"` mirrors horizontal panel placement (`x = margin + (availW - (nx + nw) * availW)`) so Manga layouts automatically read right-to-left without regenerating panel artwork.
- **Per-Panel Framing Controls:** `cropX` (`0..1`), `cropY` (`0..1`), and `cropScale` (`>= 1`) pan/zoom artwork cleanly inside SVG `<clipPath>` boxes.

## Lettering Engine & Collision Detection

- **7 Comic Text Element Types:** `speech_bubble`, `thought_bubble` (cloud scalloped path), `whisper_bubble` (dashed ellipse), `shout_bubble` (spiked burst path), `narration_box`, `caption_box`, and stylized outlined `sfx`.
- **7 Tail Directions:** `bottom_left`, `bottom_right`, `top_left`, `top_right`, `left`, `right`, `none` (plus optional `tailTargetX`/`tailTargetY`).
- **Unicode & Devanagari Support (`wrapComicText`, `fontFamilyStack`):** Width estimation handles Latin, Devanagari (`U+0900–U+097F`), and CJK runes cleanly using fallback fonts `"Comic Sans MS", "Trebuchet MS", "Nirmala UI", "Noto Sans Devanagari", "Noto Sans CJK SC", sans-serif`. Verified on Windows with Roman Hindi and Hindi Unicode text.
- **Collision Detector (`detectTextCollisions`):** Warns live on overlapping lettering boxes (`overlap`), page safe-zone overflow (`out_of_bounds`), and text height overflow (`text_overflow`).

# Editorial Comic Storybook Layout Engine

## 1. Design Benchmark

Modeled directly after the four user-provided editorial comic reference screenshots:
- Pure crisp white magazine paper (`#ffffff`) with deep readable ink (`#18181b` / `#27272a`) — never dark muddied backgrounds inside reading pages.
- Centered vertical reading flow (`680px–720px` editorial column) alternating prose narration, bold condensed uppercase chapter headings, full-width standalone illustrations with italic captions, and sharp multi-panel comic spreads.
- Strict no-text-clipping guarantee: zero `overflow: hidden` or fixed `max-height` caps on `.prose` containers.
- Automatic variation across block types (`narration`, `character_intro`, `hero_illustration`, `full_illustration`, `panel_sequence_2`, `panel_sequence_3`, `action_panel`, `dramatic_reveal`, `closing_illustration`) so consecutive pages never look repetitive.

## 2. Block Rendering Rules (`src/lib/storybook/html-renderer.ts`)

- **Cover Page (`.cover-page`)**: Full-bleed edge artwork (`@page :first { margin: 0 }`), top editorial eyebrow + bold uppercase masthead title + subtitle, bottom hairline + italic cover caption.
- **Chapter Header**: Red small-caps chapter counter + condensed bold uppercase title + lead deck paragraph + crisp hairline divider.
- **Narration & Intro Blocks**: Flowing multi-paragraph prose (`proseMarkup`) printed above or alongside visuals.
- **Hero / Character / Dramatic / Full / Closing Art Blocks**: Wrapped in `<figure class="editorial-figure">` (`break-inside: avoid` / `page-break-inside: avoid`) with crisp `1px` frame, stacked dialogue pills below/over art without cropping artwork subjects, and centered italic caption below.
- **2-Panel & 3-Panel Sequences (`.panel-grid-2`, `.panel-grid-3`)**: Sharp black comic-border panel boxes with sequential dialogue caption boxes neatly nested above or inside safe corners (`speech`, `thought`, `caption` styles) plus shared sequence caption underneath.
- **Character & World Appendix**: Styled closing index summarizing canonical Character Cast and World Bible environments.

## 3. Verified Block Variety in Live Runs

During live automated tests across three languages, Gemini planning generated rich mixed layouts such as:
`narration -> character_intro -> hero_illustration -> panel_sequence_2 -> action_panel -> narration -> character_intro -> panel_sequence_3 -> dramatic_reveal -> hero_illustration -> panel_sequence_2 -> closing_illustration` (3 chapters, 12 blocks -> 9-page PDF in English; 3 chapters, 10 blocks -> 7-page PDF in Roman Hindi; 3 chapters, 9 blocks -> 7-page PDF in Telugu).

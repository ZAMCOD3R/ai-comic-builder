# Visual Comparison Against Reference Editorial Screenshots

Rendered headless Chromium previews (`preview-en.png`, `preview-te.png`, `preview-hi.png`) and exported multi-page PDFs were inspected directly against the four user-provided reference screenshots:

| Reference Layout Standard | ZAM Editorial Storybook Implementation | Verification Status |
|---|---|---|
| Pure white `#ffffff` editorial background with deep dark charcoal body text | Styled globally in `src/lib/storybook/html-renderer.ts` (`background: #ffffff`, color `#18181b`) across both in-app HTML Preview and A4/Letter PDF export | Verified Visually |
| Bold condensed uppercase chapter headings and issue masthead typography | Full-bleed dark-scrim Cover Page (`@page :first`) followed by crisp uppercase `.chapter-header` and `.section-heading` titles in English, Telugu, and Roman Hindi | Verified Visually |
| Flowing, unclipped story prose before and after visuals | Removed CSS `max-height` / clipping rules on `.prose`; paragraphs wrap naturally across pages with clear vertical spacing | Verified Visually |
| Large standalone hero & character illustrations + italic captions underneath | `.editorial-figure` keeps figure artwork, dialogue callout pills, and centered italic `<figcaption>` together using `break-inside: avoid` | Verified Visually |
| Crisp 2-panel and 3-panel sequential comic spreads with dialogue boxes | `.panel-grid-2` and `.panel-grid-3` render thick black-framed comic panels with readable `.dialogue.speech`, `.thought`, and `.caption` boxes separated from raw artwork | Verified Visually |
| Multilingual typography fidelity (`en`, `te`, `hi-Latn`) | Telugu Unicode glyphs and Hinglish copy rendered cleanly in Nirmala UI / Noto Sans Telugu without clipping, boxes, Devanagari leaks, or stray CJK characters | Verified Visually |

# Strict Three-Language System (`en`, `te`, `hi-Latn`)

## 1. Visible Language Policy

Visible UI language controls and story/PDF output pickers expose **exactly three languages**:

| Code | Label | Native Label | Script Rule |
|---|---|---|---|
| `en` | English | English | Standard English narrative & UI |
| `te` | Telugu | తెలుగు | Native Telugu Unicode (`\u0C00–\u0C7F`), readable sans typography (`Nirmala UI` / `Noto Sans Telugu`) |
| `hi-Latn` | Roman Hindi (Hinglish) | Roman Hindi | Latin script ONLY — explicit prompt ban + QC check against Devanagari (`\u0900–\u097F`) |

## 2. Removal of Chinese / Japanese / Korean (`zh`, `ja`, `ko`)

- `src/i18n/routing.ts`: `locales: ["en", "te", "hi-Latn"]`, `defaultLocale: "en"`.
- `src/proxy.ts`: Intercepts legacy `/zh`, `/ja`, `/ko` prefixes (including deep routes such as `/zh/settings`) and safely redirects (`307`) to `/en...`. Verified in Chromium browser QA (`/zh -> /en`, HTTP `200`).
- `src/components/language-switcher.tsx`: Renders strictly `English`, `తెలుగు`, `Roman Hindi`.
- Translation files:
  - `messages/en.json`: Complete English UI + `storybook` namespace.
  - `messages/te.json`: 100% key parity in Telugu Unicode.
  - `messages/hi-Latn.json`: 100% key parity in Roman Hindi (Hinglish).

## 3. Multilingual AI Output & QC Enforcement

- `src/lib/language.ts` (`normalizeLanguage`, `buildLanguagePromptDirective`): Injects strict language directives into Theory Analysis, Creative Suggestions, Story Expansion, World Building, Character Extraction, and Editorial Storybook Planning while keeping pure `visualPrompt` fields in English for image models.
- `src/lib/storybook/qc.ts`: Verifies Telugu storybooks contain Telugu Unicode (`[\u0C00-\u0C7F]`) and Roman Hindi storybooks contain zero Devanagari characters (`![\u0900-\u097F]`).
- Automated E2E verification confirmed **zero Chinese CJK characters (`\u4E00–\u9FFF`)** across rendered HTML and `pdfjs-dist` extracted text in all three languages (`en`, `te`, `hi-Latn`).

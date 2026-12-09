# HTML Preview & Real Editorial PDF Exporter

## 1. HTML Preview (`GET /api/projects/[id]/storybook/preview` & UI Integration)

- Renders a self-contained UTF-8 HTML document using `buildStorybookHtml(bundle, { pageSize })` (`A4` or `Letter`), embedding local artwork assets cleanly as `data:image/*;base64,...` URIs validated via `isSafeUploadPath()`.
- **Browser Auth Fix Applied During QA:** `assertProjectOwnership` enforces custom `x-user-id` request headers (`apiFetch`). Direct `<iframe src="...">` loading omits `x-user-id`, causing a 404. `StorybookStudio` (`src/components/storybook/storybook-studio.tsx`) now fetches preview HTML via authenticated `apiFetch` and injects it into `<iframe srcDoc={previewHtml} />`, with an **Open Full Tab** button launching a `Blob` URL window — preserving strict `x-user-id` ownership verification while delivering `200 OK` live preview rendering.

## 2. Print CSS & Pagination (`src/lib/storybook/html-renderer.ts`)

- `@page { size: A4 portrait; margin: 18mm 17mm 19mm 17mm; @bottom-center { content: "Page " counter(page); ... } }` (and `Letter` option).
- `@page :first { margin: 0; @bottom-center { content: ""; } }` so cover art fills page 1 cleanly without stray margins or footers.
- `-webkit-print-color-adjust: exact; print-color-adjust: exact;` preserves speech bubbles, cover gradients, and dark panel borders in PDF output.
- Font stack prioritizes Telugu and Latin legibility (`"Nirmala UI", "Noto Sans Telugu", "Gautami", "Segoe UI", Arial, sans-serif`) locally and via `fonts-noto-core` / Noto Telugu packages in Docker.

## 3. PDF Generation Pipeline (`src/lib/storybook/pdf-exporter.ts`)

- Resolves executable (`PUPPETEER_EXECUTABLE_PATH`, `CHROME_BIN`, Google Chrome, or Microsoft Edge `msedge.exe`).
- Writes temporary print HTML to OS temp dir, runs headless Chromium/Edge with `--headless=new --disable-gpu --no-sandbox --no-pdf-header-footer --print-to-pdf=...`.
- Saves versioned PDFs into `uploads/projects/<projectId>/storybooks/<bookId>/storybook-<id>.pdf`, runs `runStorybookQualityChecks`, and records `latestPdfUrl` + `qcReportJson` in SQLite.
- If Chromium is missing on a bare environment, exports a clean print-ready `.html` fallback cleanly rather than crashing.

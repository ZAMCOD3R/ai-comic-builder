# Phase 6E — Rendering & Multi-Format Comic Export Engine

## Architecture & Pipeline

- **Rasterizer & Job Coordinator:** [exporter.ts](file:///d:/Project_Comi/src/lib/comic/exporter.ts)
- **Pure PDF Writer:** [pdf-writer.ts](file:///d:/Project_Comi/src/lib/comic/pdf-writer.ts)
- **API Routes:**
  - `POST` [pages/[pageId]/render/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/pages/[pageId]/render/route.ts)
  - `GET / POST` [export/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/export/route.ts)
  - `GET` [export/[jobId]/download/route.ts](file:///d:/Project_Comi/src/app/api/projects/[id]/comics/[issueId]/export/[jobId]/download/route.ts)
  - Static/upload MIME support extended in [uploads/[...path]/route.ts](file:///d:/Project_Comi/src/app/api/uploads/[...path]/route.ts) (`.pdf`, `.zip`).

## Rendering & Packaging Details

1. **Deterministic Vector-to-Raster SVG Rasterizer (`rasterizeSvgToPng`):**
   - Primary engine on Windows: Headless Chromium/Edge (`msedge.exe` / Chrome/Chromium detected at runtime via `findChromiumBinary()`) rendering a temporary local HTML wrapper embedding the SVG cleanly (`--headless=new --screenshot --window-size=... --force-device-scale-factor=1`), cropped/normalized via FFmpeg if needed. Verified crisp Latin + Devanagari rendering via system fonts (`Nirmala UI`).
   - Automatic Fallback: Pure FFmpeg (`ffmpeg -y -i page.svg`) when Chromium is absent in minimal containers.
2. **Multi-Page Edge-to-Edge PDF 1.4 Writer (`buildComicPdfBuffer`):**
   - Zero-dependency TypeScript binary PDF 1.4 writer parsing JPEG SOF0/1/2 dimensions, embedding each JPG stream via `/Filter /DCTDecode`, converting pixel dimensions cleanly at 150-DPI (`(px * 72) / 150` points), and writing an exact cross-reference (`xref`) table.
   - Verified directly via `pdfjs-dist` (`getDocument()`) confirming exact page counts (Cover + Story Pages + Credits Page) and valid streams.
3. **Export Formats & Presets:**
   - Formats: `pdf`, `png_zip`, `jpg_zip`, `full_zip` (PDF + PNGs + JPGs + `issue_metadata.json`), and `single_png`.
   - Resolution Presets: `digital_standard` (`1.0x`), `high_res` (`1.25x`), `print_300dpi` (`1.5x` sRGB RGB PDF/images — external CMYK prepress note documented in preset metadata).
   - Safety: Ownership-enforced (`assertProjectOwnership`), `409` duplicate in-flight guard per `(issueId, format)`, `isSafeUploadPath` traversal check on download, and `Cache-Control: no-store` attachment headers.

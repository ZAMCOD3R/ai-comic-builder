import fs from "node:fs";
import path from "node:path";
import { isSafeUploadPath } from "@/lib/upload-validation";
import type {
  StorybookBlockDTO,
  StorybookBundleDTO,
  StorybookDialogueLine,
} from "./types";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function storedPathToAbsolute(storedPath: string): string | null {
  const normalized = storedPath.replace(/\\/g, "/");
  const relative = normalized.startsWith("/api/uploads/")
    ? normalized.slice("/api/uploads/".length)
    : normalized.replace(/^.*?uploads\//, "");
  const candidate = path.resolve(UPLOAD_DIR, relative);
  if (!isSafeUploadPath(candidate, UPLOAD_DIR) || !fs.existsSync(candidate)) return null;
  return candidate;
}

export function storybookImageSource(storedPath?: string | null): string {
  if (!storedPath) return "";
  const absolute = storedPathToAbsolute(storedPath);
  if (!absolute) return "";
  const extension = path.extname(absolute).toLowerCase();
  const mime =
    extension === ".jpg" || extension === ".jpeg"
      ? "image/jpeg"
      : extension === ".webp"
        ? "image/webp"
        : "image/png";
  return `data:${mime};base64,${fs.readFileSync(absolute).toString("base64")}`;
}

function dialogueMarkup(lines: StorybookDialogueLine[]): string {
  if (lines.length === 0) return "";
  return `<div class="dialogue-stack">${lines
    .map(
      (line) =>
        `<p class="dialogue ${escapeHtml(line.type)}">${
          line.speaker ? `<strong>${escapeHtml(line.speaker)}:</strong> ` : ""
        }${escapeHtml(line.text)}</p>`
    )
    .join("")}</div>`;
}

function imageMarkup(imageUrl: string | null | undefined, alt: string): string {
  const src = storybookImageSource(imageUrl);
  return src
    ? `<img src="${src}" alt="${escapeHtml(alt)}" />`
    : `<div class="art-placeholder"><span>ARTWORK PENDING</span></div>`;
}

function proseMarkup(textContent: string): string {
  if (!textContent.trim()) return "";
  return `<div class="prose">${escapeHtml(textContent)
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.replaceAll("\n", "<br />")}</p>`)
    .join("")}</div>`;
}

function blockMarkup(block: StorybookBlockDTO): string {
  const headingHtml = block.title
    ? `<h3 class="section-heading">${escapeHtml(block.title)}</h3>`
    : "";
  const textHtml = proseMarkup(block.textContent);
  const captionHtml = block.caption
    ? `<figcaption class="editorial-caption">${escapeHtml(block.caption)}</figcaption>`
    : "";

  if (block.blockType === "narration") {
    return `<section class="editorial-block prose-block">${headingHtml}${textHtml}${dialogueMarkup(
      block.dialogueJson
    )}</section>`;
  }

  if (block.blockType === "dialogue_sequence") {
    return `<section class="editorial-block dialogue-block">${headingHtml}${textHtml}${dialogueMarkup(
      block.dialogueJson
    )}${block.caption ? `<p class="editorial-caption">${escapeHtml(block.caption)}</p>` : ""}</section>`;
  }

  if (block.blockType === "panel_sequence_2" || block.blockType === "panel_sequence_3") {
    const panels = block.panelsJson
      .map(
        (panel) => `<div class="comic-panel">${imageMarkup(
          panel.imageUrl,
          panel.caption || block.title || "Comic panel"
        )}${dialogueMarkup(panel.dialogueLines)}${
          panel.caption ? `<p class="panel-note">${escapeHtml(panel.caption)}</p>` : ""
        }</div>`
      )
      .join("");

    return `<section class="editorial-block sequence-block">${headingHtml}${textHtml}<figure class="figure-keep"><div class="panel-grid panels-${block.panelCount}">${panels}</div>${captionHtml}</figure></section>`;
  }

  const sizeClass =
    block.blockType === "character_intro"
      ? "art-character"
      : block.blockType === "hero_illustration" || block.blockType === "dramatic_reveal"
        ? "art-hero"
        : "art-wide";

  return `<section class="editorial-block art-block">${headingHtml}${textHtml}<figure class="figure-keep ${sizeClass}">${imageMarkup(
    block.imageUrl,
    block.caption || block.title || "Story illustration"
  )}${dialogueMarkup(block.dialogueJson)}${captionHtml}</figure></section>`;
}

export function buildStorybookHtml(
  bundle: StorybookBundleDTO,
  opts?: { pageSize?: "A4" | "Letter" }
): string {
  const lang =
    bundle.document.language === "te"
      ? "te"
      : bundle.document.language === "hi-Latn"
        ? "hi-Latn"
        : "en";
  const pageSize = opts?.pageSize === "Letter" ? "Letter" : "A4";
  const coverArt = imageMarkup(bundle.document.coverImageUrl, bundle.document.title);

  const chaptersHtml = bundle.chapters
    .map(
      (chapter) => `<article class="chapter-section">
        <header class="chapter-header">
          <p class="chapter-eyebrow">CHAPTER ${chapter.chapterOrder}</p>
          <h2 class="chapter-heading">${escapeHtml(chapter.heading)}</h2>
          ${chapter.summary ? `<p class="chapter-summary">${escapeHtml(chapter.summary)}</p>` : ""}
        </header>
        ${chapter.blocks.map((block) => blockMarkup(block)).join("")}
      </article>`
    )
    .join("");

  const worldsHtml =
    bundle.worlds.length > 0
      ? `<aside class="appendix-card">
          <p class="chapter-eyebrow">WORLD BIBLE REFERENCE</p>
          <h3 class="section-heading">UNIVERSES &amp; ENVIRONMENTS</h3>
          <div class="world-list">${bundle.worlds
            .map(
              (w) => `<div class="world-item"><strong>${escapeHtml(w.universeName)}</strong> — ${escapeHtml(
                [w.architecturalStyle, w.atmosphere, w.lighting, w.dominantColors]
                  .filter(Boolean)
                  .join(" · ")
              )}</div>`
            )
            .join("")}</div>
        </aside>`
      : "";

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(bundle.document.title)}</title>
<style>
@page {
  size: ${pageSize} portrait;
  margin: 18mm 17mm 19mm 17mm;
  @bottom-center {
    content: "Page " counter(page);
    font-family: "Nirmala UI", "Noto Sans Telugu", "Segoe UI", Arial, sans-serif;
    font-size: 8.5pt;
    color: #6b7280;
  }
}
@page :first {
  margin: 0;
  @bottom-center { content: ""; }
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #ffffff;
  color: #18181b;
  font-family: "Nirmala UI", "Noto Sans Telugu", "Gautami", "Segoe UI", Arial, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

/* Cover page */
.cover-page {
  position: relative;
  width: 100%;
  min-height: 296mm;
  background: #0f172a;
  color: #ffffff;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 20mm 18mm;
  break-after: page;
  page-break-after: always;
}
.cover-bg {
  position: absolute;
  inset: 0;
}
.cover-bg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.72;
}
.cover-bg .art-placeholder {
  width: 100%;
  height: 100%;
  background: radial-gradient(circle at 65% 35%, #b91c1c, #1e293b 45%, #090d16 80%);
}
.cover-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(2,6,23,0.75) 0%, rgba(2,6,23,0.18) 45%, rgba(2,6,23,0.86) 100%);
}
.cover-top, .cover-bottom {
  position: relative;
  z-index: 2;
}
.cover-kicker {
  margin: 0 0 4mm;
  font-size: 9pt;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: #fca5a5;
}
.cover-title {
  margin: 0;
  font-family: Impact, "Arial Narrow", "Nirmala UI", sans-serif;
  font-size: 38pt;
  line-height: 0.94;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.cover-subtitle {
  margin: 5mm 0 0;
  max-width: 135mm;
  font-size: 11.5pt;
  line-height: 1.5;
  color: #e2e8f0;
}
.cover-caption {
  margin: 0;
  border-top: 1px solid rgba(255,255,255,0.45);
  padding-top: 4mm;
  font-size: 9.5pt;
  font-style: italic;
  color: #f1f5f9;
}

/* Reference-inspired clean white editorial reading column */
.editorial-main {
  max-width: 174mm;
  margin: 0 auto;
  padding: 6mm 0 12mm;
}
.chapter-section {
  margin-bottom: 12mm;
}
.chapter-header {
  margin: 8mm 0 5mm;
  padding-bottom: 3mm;
  border-bottom: 2px solid #111827;
  break-after: avoid;
  page-break-after: avoid;
}
.chapter-eyebrow {
  margin: 0 0 1.5mm;
  font-size: 8.5pt;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #b91c1c;
}
.chapter-heading {
  margin: 0;
  font-family: Impact, "Arial Narrow", "Nirmala UI", "Noto Sans Telugu", sans-serif;
  font-size: 22pt;
  line-height: 1.05;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: #09090b;
}
.chapter-summary {
  margin: 2.5mm 0 0;
  font-size: 10pt;
  line-height: 1.55;
  color: #4b5563;
}
.section-heading {
  margin: 6mm 0 2.5mm;
  font-family: Impact, "Arial Narrow", "Nirmala UI", "Noto Sans Telugu", sans-serif;
  font-size: 15pt;
  line-height: 1.1;
  text-transform: uppercase;
  color: #111827;
  break-after: avoid;
  page-break-after: avoid;
}
.editorial-block {
  margin-bottom: 7mm;
}
.prose {
  font-size: 10.5pt;
  line-height: 1.68;
  color: #1f2937;
  orphans: 3;
  widows: 3;
}
.prose p {
  margin: 0 0 3.5mm;
}

/* Illustrations kept together cleanly with italic captions beneath */
.figure-keep {
  margin: 4mm 0 2mm;
  break-inside: avoid;
  page-break-inside: avoid;
}
.figure-keep img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 165mm;
  object-fit: cover;
  object-position: center 20%;
  border-radius: 2px;
  border: 1px solid #e5e7eb;
}
.art-character img {
  max-height: 150mm;
  object-fit: contain;
  background: #fafafa;
}
.art-hero img {
  max-height: 168mm;
}
.art-placeholder {
  width: 100%;
  min-height: 62mm;
  display: grid;
  place-items: center;
  background: #f3f4f6;
  border: 1px dashed #9ca3af;
  color: #6b7280;
  font-size: 9pt;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.editorial-caption {
  margin-top: 2.5mm;
  text-align: center;
  font-size: 9pt;
  font-style: italic;
  line-height: 1.45;
  color: #52525b;
}

/* Sequential 2-panel & 3-panel comic grids */
.panel-grid {
  display: grid;
  gap: 3mm;
  align-items: stretch;
}
.panels-2 {
  grid-template-columns: 1fr 1fr;
}
.panels-3 {
  grid-template-columns: 1.15fr 1fr;
  grid-template-rows: 1fr 1fr;
}
.panels-3 .comic-panel:first-child {
  grid-row: 1 / span 2;
}
.comic-panel {
  position: relative;
  border: 2px solid #0f172a;
  background: #ffffff;
  overflow: hidden;
  min-height: 58mm;
}
.comic-panel img {
  width: 100%;
  height: 100%;
  max-height: 120mm;
  object-fit: cover;
  object-position: center 20%;
}
.panels-3 .comic-panel:first-child img {
  max-height: 145mm;
}
.panel-note {
  margin: 0;
  padding: 2mm 2.5mm;
  border-top: 1.5px solid #0f172a;
  background: #fef9c3;
  color: #111827;
  font-size: 8.5pt;
  font-style: italic;
}

/* Crisp Speech & Caption Overlays */
.dialogue-stack {
  display: flex;
  flex-wrap: wrap;
  gap: 2mm;
  margin-top: 2.5mm;
}
.comic-panel .dialogue-stack {
  position: absolute;
  top: 2.5mm;
  left: 2.5mm;
  right: 2.5mm;
  margin-top: 0;
  pointer-events: none;
}
.dialogue {
  margin: 0;
  max-width: 92%;
  padding: 2mm 3mm;
  border-radius: 6px;
  border: 1.5px solid #111827;
  background: rgba(255, 255, 255, 0.95);
  color: #111827;
  font-size: 8.8pt;
  line-height: 1.35;
}
.dialogue.thought {
  border-style: dashed;
}
.dialogue.caption {
  border-radius: 2px;
  background: #fef3c7;
  font-style: italic;
}

.appendix-card, .credits-footer {
  margin-top: 10mm;
  padding: 5mm;
  border: 1px solid #e5e7eb;
  background: #fafafa;
  break-inside: avoid;
  page-break-inside: avoid;
}
.world-list {
  display: grid;
  gap: 2mm;
  font-size: 9pt;
  line-height: 1.5;
  color: #374151;
}
.credits-footer {
  text-align: center;
  font-size: 9.5pt;
  color: #4b5563;
}
@media screen {
  body { background: #f3f4f6; padding: 16px; }
  .cover-page, .editorial-main {
    background: #ffffff;
    max-width: 760px;
    margin: 0 auto 24px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.08);
  }
  .cover-page { min-height: 920px; background: #0f172a; }
  .editorial-main { padding: 28px 36px 40px; }
}
</style>
</head>
<body>
<section class="cover-page">
  <div class="cover-bg">${coverArt}</div>
  <div class="cover-scrim"></div>
  <div class="cover-top">
    <p class="cover-kicker">ZAM AI COMIC BUILDER PRO · ILLUSTRATED EDITION</p>
    <h1 class="cover-title">${escapeHtml(bundle.document.title)}</h1>
    ${bundle.document.subtitle ? `<p class="cover-subtitle">${escapeHtml(bundle.document.subtitle)}</p>` : ""}
  </div>
  <div class="cover-bottom">
    ${bundle.document.coverCaption ? `<p class="cover-caption">${escapeHtml(bundle.document.coverCaption)}</p>` : ""}
  </div>
</section>
<main class="editorial-main">
  ${chaptersHtml}
  ${worldsHtml}
  ${bundle.document.creditsText ? `<footer class="credits-footer"><strong>Credits:</strong> ${escapeHtml(bundle.document.creditsText)}</footer>` : ""}
</main>
</body>
</html>`;
}

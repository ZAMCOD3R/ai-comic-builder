import { resolvePagePanelRects, wrapComicText } from "./layouts";
import type {
  ComicCoverTypography,
  ComicPageDTO,
  ComicPanelRect,
  ComicTextObjectDTO,
  ReadingDirection,
} from "./types";

function escXml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function fontFamilyStack(key: string): string {
  switch (key) {
    case "serif":
    case "classic_serif":
      return `"Georgia", "Nirmala UI", "Noto Serif Devanagari", serif`;
    case "impact":
    case "impact_bold":
      return `"Impact", "Arial Black", "Nirmala UI", sans-serif`;
    case "mono":
    case "cyber_sans":
      return `"Segoe UI Semibold", "Nirmala UI", "Noto Sans", sans-serif`;
    case "comic_sans":
    default:
      return `"Comic Sans MS", "Trebuchet MS", "Nirmala UI", "Noto Sans Devanagari", "Noto Sans CJK SC", sans-serif`;
  }
}

function buildTailPolygon(
  bx: number,
  by: number,
  bw: number,
  bh: number,
  obj: ComicTextObjectDTO
): string {
  if (obj.tailDirection === "none") return "";

  const tailLen = Math.max(18, Math.min(38, bh * 0.35));
  let base1X = bx + bw * 0.25;
  let base1Y = by + bh - 2;
  let base2X = base1X + Math.min(26, bw * 0.14);
  let base2Y = by + bh - 2;
  let tipX = obj.tailTargetX ? obj.tailTargetX * (bx / Math.max(0.001, obj.x)) : base1X - 10;
  let tipY = base1Y + tailLen;

  switch (obj.tailDirection) {
    case "bottom_right":
      base1X = bx + bw * 0.65;
      base2X = base1X + Math.min(26, bw * 0.14);
      tipX = base2X + 12;
      tipY = by + bh + tailLen;
      break;
    case "top_left":
      base1X = bx + bw * 0.22;
      base1Y = by + 2;
      base2X = base1X + Math.min(26, bw * 0.14);
      base2Y = by + 2;
      tipX = base1X - 10;
      tipY = by - tailLen;
      break;
    case "top_right":
      base1X = bx + bw * 0.68;
      base1Y = by + 2;
      base2X = base1X + Math.min(26, bw * 0.14);
      base2Y = by + 2;
      tipX = base2X + 10;
      tipY = by - tailLen;
      break;
    case "left":
      base1X = bx + 2;
      base1Y = by + bh * 0.35;
      base2X = bx + 2;
      base2Y = by + bh * 0.6;
      tipX = bx - tailLen;
      tipY = by + bh * 0.52;
      break;
    case "right":
      base1X = bx + bw - 2;
      base1Y = by + bh * 0.35;
      base2X = bx + bw - 2;
      base2Y = by + bh * 0.6;
      tipX = bx + bw + tailLen;
      tipY = by + bh * 0.52;
      break;
    case "bottom_left":
    default:
      tipX = base1X - 12;
      tipY = by + bh + tailLen;
      break;
  }

  return `<polygon points="${Math.round(base1X)},${Math.round(base1Y)} ${Math.round(base2X)},${Math.round(base2Y)} ${Math.round(tipX)},${Math.round(tipY)}" fill="${escXml(obj.bgColor || "#ffffff")}" stroke="${escXml(obj.borderColor || "#111827")}" stroke-width="2.5" stroke-linejoin="round" />
  <line x1="${Math.round(base1X + 1)}" y1="${Math.round(base1Y)}" x2="${Math.round(base2X - 1)}" y2="${Math.round(base2Y)}" stroke="${escXml(obj.bgColor || "#ffffff")}" stroke-width="4" />`;
}

function buildShoutBurstPath(bx: number, by: number, bw: number, bh: number): string {
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const spikes = 16;
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i * Math.PI) / spikes;
    const rx = i % 2 === 0 ? bw * 0.54 : bw * 0.44;
    const ry = i % 2 === 0 ? bh * 0.58 : bh * 0.42;
    pts.push(`${Math.round(cx + Math.cos(angle) * rx)},${Math.round(cy + Math.sin(angle) * ry)}`);
  }
  return `M ${pts.join(" L ")} Z`;
}

export function renderTextObjectSvg(
  obj: ComicTextObjectDTO,
  pageWidth: number,
  pageHeight: number
): string {
  const scale = pageWidth / 1200;
  const bx = Math.round(obj.x * pageWidth);
  const by = Math.round(obj.y * pageHeight);
  const bw = Math.max(80, Math.round(obj.width * pageWidth));
  const bh = Math.max(44, Math.round(obj.height * pageHeight));
  const fontSize = Math.max(12, Math.round((obj.fontSize || 24) * scale));
  const fontFamily = fontFamilyStack(obj.fontFamily);
  const { lines, requiredHeightPx } = wrapComicText(obj.content, bw, fontSize);
  const finalBh = Math.max(bh, Math.round(requiredHeightPx));

  const bg = escXml(obj.bgColor || "#ffffff");
  const border = escXml(obj.borderColor || "#111827");
  const textFill = escXml(obj.textColor || "#111827");

  if (obj.type === "sfx") {
    const cx = bx + bw / 2;
    const cy = by + finalBh / 2;
    return `<g transform="rotate(-7 ${cx} ${cy})">
      <text x="${cx}" y="${cy + fontSize * 0.35}" text-anchor="middle" font-family="${escXml(fontFamilyStack("impact"))}" font-size="${Math.round(fontSize * 1.9)}" font-weight="900" fill="${escXml(obj.textColor || "#ef4444")}" stroke="#111827" stroke-width="${Math.max(3, Math.round(4 * scale))}" paint-order="stroke">${escXml(obj.content)}</text>
    </g>`;
  }

  let shapeSvg = "";
  if (obj.type === "narration_box" || obj.type === "caption_box") {
    const fill = obj.type === "narration_box" ? (obj.bgColor || "#fef3c7") : bg;
    shapeSvg = `<rect x="${bx}" y="${by}" width="${bw}" height="${finalBh}" rx="4" fill="${escXml(fill)}" stroke="${border}" stroke-width="${Math.max(2, Math.round(3 * scale))}" />`;
  } else if (obj.type === "shout_bubble") {
    shapeSvg = `<path d="${buildShoutBurstPath(bx, by, bw, finalBh)}" fill="${bg}" stroke="${border}" stroke-width="${Math.max(2.5, Math.round(3.5 * scale))}" stroke-linejoin="round" />`;
  } else if (obj.type === "thought_bubble") {
    const tailDots =
      obj.tailDirection === "none"
        ? ""
        : `<circle cx="${bx + Math.round(bw * 0.22)}" cy="${by + finalBh + 12}" r="6" fill="${bg}" stroke="${border}" stroke-width="2" />
           <circle cx="${bx + Math.round(bw * 0.16)}" cy="${by + finalBh + 24}" r="4" fill="${bg}" stroke="${border}" stroke-width="2" />`;
    shapeSvg = `${tailDots}<rect x="${bx}" y="${by}" width="${bw}" height="${finalBh}" rx="${Math.round(finalBh * 0.45)}" fill="${bg}" stroke="${border}" stroke-width="${Math.max(2, Math.round(2.5 * scale))}" stroke-dasharray="8 4" />`;
  } else {
    const dash = obj.type === "whisper_bubble" ? `stroke-dasharray="7 5"` : "";
    const rx = Math.round(Math.min(bw, finalBh) * 0.42);
    shapeSvg = `${buildTailPolygon(bx, by, bw, finalBh, obj)}
      <rect x="${bx}" y="${by}" width="${bw}" height="${finalBh}" rx="${rx}" fill="${bg}" stroke="${border}" stroke-width="${Math.max(2, Math.round(2.8 * scale))}" ${dash} />`;
  }

  const lineHeight = Math.round(fontSize * 1.28);
  const startY = Math.round(
    by + (finalBh - lines.length * lineHeight) / 2 + fontSize * 0.88
  );
  const textAnchor =
    obj.textAlign === "left" ? "start" : obj.textAlign === "right" ? "end" : "middle";
  const textX =
    obj.textAlign === "left"
      ? bx + Math.round(16 * scale)
      : obj.textAlign === "right"
        ? bx + bw - Math.round(16 * scale)
        : Math.round(bx + bw / 2);

  const tspans = lines
    .map(
      (ln, idx) =>
        `<tspan x="${textX}" y="${startY + idx * lineHeight}">${escXml(ln)}</tspan>`
    )
    .join("");

  const fontWeight = obj.type === "shout_bubble" ? "800" : "600";
  return `<g>
    ${shapeSvg}
    <text text-anchor="${textAnchor}" font-family="${escXml(fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${textFill}">${tspans}</text>
  </g>`;
}

/**
 * Build deterministic SVG string for any comic page.
 * `resolveImageHref` converts fileUrl -> browser URL or server-side base64 data URI.
 */
export function buildComicPageSvg(params: {
  page: ComicPageDTO;
  pageWidth: number;
  pageHeight: number;
  readingDirection: ReadingDirection;
  resolveImageHref: (fileUrl: string) => string;
}): { svg: string; rects: ComicPanelRect[] } {
  const { page, pageWidth, pageHeight, readingDirection, resolveImageHref } = params;
  const scale = pageWidth / 1200;
  const rects = resolvePagePanelRects({
    layoutId: page.layoutId,
    pageWidth,
    pageHeight,
    gutterPx: Math.round((page.gutterPx || 16) * scale),
    readingDirection,
    panelCountOverride: page.panels.length,
  });

  const defs: string[] = [];
  const panelSvgParts: string[] = [];
  const borderWidth = Math.max(2, Math.round((page.borderPx || 3) * scale));

  for (let i = 0; i < rects.length; i++) {
    const rect = rects[i];
    const panel =
      page.panels.find((p) => p.panelOrder === rect.panelOrder) ??
      page.panels[i] ??
      null;
    const clipId = `clip_panel_${page.id.replace(/[^a-zA-Z0-9]/g, "")}_${i}`;
    defs.push(
      `<clipPath id="${clipId}"><rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" /></clipPath>`
    );

    const activeAsset =
      panel?.assets?.find((a) => a.id === panel.activeAssetId && a.fileUrl) ??
      panel?.assets?.find((a) => a.isActive === 1 && a.fileUrl) ??
      null;

    if (activeAsset?.fileUrl) {
      const href = resolveImageHref(activeAsset.fileUrl);
      const cropScale = Math.max(1, panel?.cropScale || 1);
      const imgW = Math.round(rect.w * cropScale);
      const imgH = Math.round(rect.h * cropScale);
      const offsetX = Math.round((0.5 - (panel?.cropX ?? 0.5)) * (imgW - rect.w));
      const offsetY = Math.round((0.5 - (panel?.cropY ?? 0.5)) * (imgH - rect.h));
      const imgX = rect.x - Math.round((imgW - rect.w) / 2) + offsetX;
      const imgY = rect.y - Math.round((imgH - rect.h) / 2) + offsetY;

      panelSvgParts.push(`<g clip-path="url(#${clipId})">
        <rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" fill="#f1f5f9" />
        <image href="${escXml(href)}" x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid slice" />
      </g>
      <rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" fill="none" stroke="#111827" stroke-width="${borderWidth}" />`);
    } else {
      panelSvgParts.push(`<g>
        <rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" fill="#f8fafc" stroke="#64748b" stroke-width="${borderWidth}" stroke-dasharray="10 6" />
        <text x="${Math.round(rect.x + rect.w / 2)}" y="${Math.round(rect.y + rect.h / 2)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("comic_sans"))}" font-size="${Math.round(20 * scale)}" fill="#64748b">Panel ${rect.panelOrder} — No Artwork</text>
      </g>`);
    }
  }

  const orderedText = [...(page.textObjects || [])].sort(
    (a, b) => (a.layerOrder ?? 1) - (b.layerOrder ?? 1)
  );
  const textSvgParts = orderedText.map((obj) =>
    renderTextObjectSvg(obj, pageWidth, pageHeight)
  );

  const footerY = pageHeight - Math.round(pageHeight * 0.015);
  const footerSvg = `<text x="${Math.round(pageWidth / 2)}" y="${footerY}" text-anchor="middle" font-family="${escXml(fontFamilyStack("comic_sans"))}" font-size="${Math.round(18 * scale)}" font-weight="700" fill="#475569">${page.pageNumber}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${pageHeight}" viewBox="0 0 ${pageWidth} ${pageHeight}">
  <defs>${defs.join("")}</defs>
  <rect x="0" y="0" width="${pageWidth}" height="${pageHeight}" fill="${escXml(page.backgroundColor || "#ffffff")}" />
  ${panelSvgParts.join("\n")}
  ${textSvgParts.join("\n")}
  ${footerSvg}
</svg>`;

  return { svg, rects };
}

export function buildComicCoverSvg(params: {
  titleText: string;
  subtitleText?: string;
  issueBadgeText?: string;
  artworkHref?: string | null;
  typography: ComicCoverTypography;
  pageWidth: number;
  pageHeight: number;
}): string {
  const {
    titleText,
    subtitleText = "",
    issueBadgeText = "#1",
    artworkHref,
    typography,
    pageWidth,
    pageHeight,
  } = params;
  const scale = pageWidth / 1200;
  const titleFont = fontFamilyStack(typography.fontStyle || "impact_bold");
  const titleColor = typography.titleColor || "#ffffff";
  const accentColor = typography.accentColor || "#ef4444";
  const layout = typography.layout || "top_banner";

  const { lines } = wrapComicText(titleText, pageWidth * 0.86, Math.round(86 * scale));
  const titleBaseY =
    layout === "bottom_dramatic"
      ? Math.round(pageHeight * 0.72)
      : layout === "cinematic_center"
        ? Math.round(pageHeight * 0.44)
        : Math.round(pageHeight * 0.14);

  const titleSvg = lines
    .map(
      (ln, i) =>
        `<text x="${Math.round(pageWidth / 2)}" y="${titleBaseY + i * Math.round(92 * scale)}" text-anchor="middle" font-family="${escXml(titleFont)}" font-size="${Math.round(86 * scale)}" font-weight="900" fill="${escXml(titleColor)}" stroke="#090d16" stroke-width="${Math.round(8 * scale)}" paint-order="stroke">${escXml(ln.toUpperCase())}</text>`
    )
    .join("");

  const subY = titleBaseY + lines.length * Math.round(92 * scale) + Math.round(14 * scale);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${pageHeight}" viewBox="0 0 ${pageWidth} ${pageHeight}">
  <defs>
    <linearGradient id="coverScrimTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#020617" stop-opacity="0.72" />
      <stop offset="45%" stop-color="#020617" stop-opacity="0.08" />
      <stop offset="100%" stop-color="#020617" stop-opacity="0.75" />
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${pageWidth}" height="${pageHeight}" fill="#0f172a" />
  ${artworkHref ? `<image href="${escXml(artworkHref)}" x="0" y="0" width="${pageWidth}" height="${pageHeight}" preserveAspectRatio="xMidYMid slice" />` : ""}
  <rect x="0" y="0" width="${pageWidth}" height="${pageHeight}" fill="url(#coverScrimTop)" />
  <rect x="${Math.round(48 * scale)}" y="${Math.round(44 * scale)}" width="${Math.round(150 * scale)}" height="${Math.round(54 * scale)}" rx="${Math.round(8 * scale)}" fill="${escXml(accentColor)}" />
  <text x="${Math.round(123 * scale)}" y="${Math.round(81 * scale)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("impact_bold"))}" font-size="${Math.round(30 * scale)}" font-weight="900" fill="#ffffff">${escXml(issueBadgeText)}</text>
  ${titleSvg}
  ${subtitleText ? `<text x="${Math.round(pageWidth / 2)}" y="${subY}" text-anchor="middle" font-family="${escXml(fontFamilyStack("cyber_sans"))}" font-size="${Math.round(32 * scale)}" font-weight="700" fill="#e2e8f0" stroke="#020617" stroke-width="${Math.round(4 * scale)}" paint-order="stroke">${escXml(subtitleText)}</text>` : ""}
  <rect x="${Math.round(24 * scale)}" y="${Math.round(24 * scale)}" width="${pageWidth - Math.round(48 * scale)}" height="${pageHeight - Math.round(48 * scale)}" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="${Math.round(3 * scale)}" />
</svg>`;
}

export function buildCreditsPageSvg(params: {
  title: string;
  creditsText: string;
  characterNames: string[];
  pageWidth: number;
  pageHeight: number;
}): string {
  const { title, creditsText, characterNames, pageWidth, pageHeight } = params;
  const scale = pageWidth / 1200;
  const cx = Math.round(pageWidth / 2);
  const lines = wrapComicText(
    creditsText || "Generated with ZAM AI Comic Builder Pro using user-authored story and approved character references.",
    pageWidth * 0.72,
    Math.round(26 * scale)
  ).lines;

  const creditSvg = lines
    .map(
      (ln, idx) =>
        `<text x="${cx}" y="${Math.round(pageHeight * 0.42) + idx * Math.round(40 * scale)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("cyber_sans"))}" font-size="${Math.round(26 * scale)}" fill="#334155">${escXml(ln)}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${pageHeight}" viewBox="0 0 ${pageWidth} ${pageHeight}">
  <rect x="0" y="0" width="${pageWidth}" height="${pageHeight}" fill="#ffffff" />
  <rect x="${Math.round(60 * scale)}" y="${Math.round(60 * scale)}" width="${pageWidth - Math.round(120 * scale)}" height="${pageHeight - Math.round(120 * scale)}" fill="none" stroke="#0f172a" stroke-width="${Math.round(4 * scale)}" />
  <text x="${cx}" y="${Math.round(pageHeight * 0.24)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("impact_bold"))}" font-size="${Math.round(54 * scale)}" font-weight="900" fill="#0f172a">${escXml(title.toUpperCase())}</text>
  <text x="${cx}" y="${Math.round(pageHeight * 0.30)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("cyber_sans"))}" font-size="${Math.round(22 * scale)}" font-weight="700" fill="#64748b">PRODUCTION CREDITS &amp; CHARACTER CAST</text>
  ${creditSvg}
  <text x="${cx}" y="${Math.round(pageHeight * 0.68)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("cyber_sans"))}" font-size="${Math.round(22 * scale)}" font-weight="700" fill="#0f172a">Featured Cast: ${escXml(characterNames.join(" • ") || "Original Ensemble")}</text>
  <text x="${cx}" y="${Math.round(pageHeight * 0.88)}" text-anchor="middle" font-family="${escXml(fontFamilyStack("cyber_sans"))}" font-size="${Math.round(18 * scale)}" fill="#94a3b8">ZAM AI Comic Builder Pro</text>
</svg>`;
}

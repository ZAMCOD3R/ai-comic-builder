import type {
  BubbleCollisionWarning,
  ComicLayoutId,
  ComicPanelRect,
  ComicTextObjectDTO,
  ReadingDirection,
} from "./types";

interface NormalizedBox {
  panelOrder: number;
  nx: number;
  ny: number;
  nw: number;
  nh: number;
}

export interface LayoutTemplate {
  id: ComicLayoutId;
  label: string;
  description: string;
  panelCount: number;
  boxes: NormalizedBox[];
}

export const COMIC_LAYOUT_TEMPLATES: LayoutTemplate[] = [
  {
    id: "splash_1",
    label: "Full-Page Splash (1)",
    description: "Single dramatic full-bleed framed panel for reveals or climaxes.",
    panelCount: 1,
    boxes: [{ panelOrder: 1, nx: 0, ny: 0, nw: 1, nh: 1 }],
  },
  {
    id: "two_horizontal",
    label: "Two Widescreen Tiers (2)",
    description: "Two stacked panoramic panels ideal for tense dialogue or arrival.",
    panelCount: 2,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 1, nh: 0.49 },
      { panelOrder: 2, nx: 0, ny: 0.51, nw: 1, nh: 0.49 },
    ],
  },
  {
    id: "three_horizontal",
    label: "Three Horizontal Tiers (3)",
    description: "Classic 3-row cinematic sequence.",
    panelCount: 3,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 1, nh: 0.32 },
      { panelOrder: 2, nx: 0, ny: 0.34, nw: 1, nh: 0.32 },
      { panelOrder: 3, nx: 0, ny: 0.68, nw: 1, nh: 0.32 },
    ],
  },
  {
    id: "vertical_strips_3",
    label: "Three Vertical Columns (3)",
    description: "Tall side-by-side panels emphasizing stature or parallel action.",
    panelCount: 3,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 0.32, nh: 1 },
      { panelOrder: 2, nx: 0.34, ny: 0, nw: 0.32, nh: 1 },
      { panelOrder: 3, nx: 0.68, ny: 0, nw: 0.32, nh: 1 },
    ],
  },
  {
    id: "hero_left_3",
    label: "Hero Left + 2 Supporting (3)",
    description: "Large vertical feature panel on left paired with two stacked reaction beats.",
    panelCount: 3,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 0.57, nh: 1 },
      { panelOrder: 2, nx: 0.59, ny: 0, nw: 0.41, nh: 0.49 },
      { panelOrder: 3, nx: 0.59, ny: 0.51, nw: 0.41, nh: 0.49 },
    ],
  },
  {
    id: "grid_4",
    label: "Classic 4-Panel Grid (4)",
    description: "Balanced 2x2 storytelling grid.",
    panelCount: 4,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 0.49, nh: 0.49 },
      { panelOrder: 2, nx: 0.51, ny: 0, nw: 0.49, nh: 0.49 },
      { panelOrder: 3, nx: 0, ny: 0.51, nw: 0.49, nh: 0.49 },
      { panelOrder: 4, nx: 0.51, ny: 0.51, nw: 0.49, nh: 0.49 },
    ],
  },
  {
    id: "cinematic_top_4",
    label: "Wide Establishing Top + 3 (4)",
    description: "Establishing top banner followed by mid row and bottom anchor.",
    panelCount: 4,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 1, nh: 0.36 },
      { panelOrder: 2, nx: 0, ny: 0.38, nw: 0.49, nh: 0.3 },
      { panelOrder: 3, nx: 0.51, ny: 0.38, nw: 0.49, nh: 0.3 },
      { panelOrder: 4, nx: 0, ny: 0.7, nw: 1, nh: 0.3 },
    ],
  },
  {
    id: "action_asymmetric_4",
    label: "Dynamic Asymmetric Action (4)",
    description: "High-energy varied proportions for battle choreography.",
    panelCount: 4,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 0.63, nh: 0.42 },
      { panelOrder: 2, nx: 0.65, ny: 0, nw: 0.35, nh: 0.42 },
      { panelOrder: 3, nx: 0, ny: 0.44, nw: 0.38, nh: 0.56 },
      { panelOrder: 4, nx: 0.4, ny: 0.44, nw: 0.6, nh: 0.56 },
    ],
  },
  {
    id: "grid_6",
    label: "Six-Panel Grid (6)",
    description: "Dense 3×2 comic grid for fast sequential beats.",
    panelCount: 6,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 0.49, nh: 0.32 },
      { panelOrder: 2, nx: 0.51, ny: 0, nw: 0.49, nh: 0.32 },
      { panelOrder: 3, nx: 0, ny: 0.34, nw: 0.49, nh: 0.32 },
      { panelOrder: 4, nx: 0.51, ny: 0.34, nw: 0.49, nh: 0.32 },
      { panelOrder: 5, nx: 0, ny: 0.68, nw: 0.49, nh: 0.32 },
      { panelOrder: 6, nx: 0.51, ny: 0.68, nw: 0.49, nh: 0.32 },
    ],
  },
  {
    id: "spread_6",
    label: "Double-Page Spread (5-Panel Wide)",
    description: "Pan-issue cosmic collision layout with centerpiece wide anchor.",
    panelCount: 5,
    boxes: [
      { panelOrder: 1, nx: 0, ny: 0, nw: 1, nh: 0.48 },
      { panelOrder: 2, nx: 0, ny: 0.5, nw: 0.32, nh: 0.24 },
      { panelOrder: 3, nx: 0.34, ny: 0.5, nw: 0.32, nh: 0.24 },
      { panelOrder: 4, nx: 0.68, ny: 0.5, nw: 0.32, nh: 0.24 },
      { panelOrder: 5, nx: 0, ny: 0.76, nw: 1, nh: 0.24 },
    ],
  },
];

export function getLayoutTemplate(layoutId?: string | null): LayoutTemplate {
  return (
    COMIC_LAYOUT_TEMPLATES.find((l) => l.id === layoutId) ??
    COMIC_LAYOUT_TEMPLATES.find((l) => l.id === "grid_4")!
  );
}

/**
 * Compute pixel-exact panel rectangles inside page safe margins, respecting gutter
 * spacing and LTR vs RTL reading order without altering dialogue text.
 */
export function resolvePagePanelRects(params: {
  layoutId: string;
  pageWidth: number;
  pageHeight: number;
  gutterPx?: number;
  marginPx?: number;
  footerReservedPx?: number;
  readingDirection?: ReadingDirection;
  panelCountOverride?: number;
}): ComicPanelRect[] {
  const tmpl = getLayoutTemplate(params.layoutId);
  const gutter = Math.max(4, params.gutterPx ?? 16);
  const margin = Math.max(20, params.marginPx ?? Math.round(params.pageWidth * 0.035));
  const footerH = params.footerReservedPx ?? Math.round(params.pageHeight * 0.032);

  const usableW = Math.max(100, params.pageWidth - margin * 2);
  const usableH = Math.max(100, params.pageHeight - margin * 2 - footerH);

  let boxes = tmpl.boxes;
  if (
    params.panelCountOverride &&
    params.panelCountOverride > boxes.length
  ) {
    // Fallback cleanly to grid_6 if user manually added extra panels beyond template capacity
    boxes = getLayoutTemplate("grid_6").boxes;
  }

  return boxes.map((b) => {
    const nx = params.readingDirection === "rtl" ? Math.max(0, 1 - b.nx - b.nw) : b.nx;
    const rawX = margin + nx * usableW;
    const rawY = margin + b.ny * usableH;
    const rawW = b.nw * usableW;
    const rawH = b.nh * usableH;

    // Carve consistent inner gutter gap cleanly between adjacent boxes
    const leftPad = nx > 0.01 ? gutter * 0.5 : 0;
    const rightPad = nx + b.nw < 0.99 ? gutter * 0.5 : 0;
    const topPad = b.ny > 0.01 ? gutter * 0.5 : 0;
    const bottomPad = b.ny + b.nh < 0.99 ? gutter * 0.5 : 0;

    return {
      panelOrder: b.panelOrder,
      x: Math.round(rawX + leftPad),
      y: Math.round(rawY + topPad),
      w: Math.max(40, Math.round(rawW - leftPad - rightPad)),
      h: Math.max(40, Math.round(rawH - topPad - bottomPad)),
    };
  });
}

function charWidthUnits(ch: string): number {
  const code = ch.codePointAt(0) ?? 32;
  // CJK & wide scripts
  if (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0xac00 && code <= 0xd7af)
  ) {
    return 1.0;
  }
  // Devanagari / Hindi glyphs (slightly wider than average lowercase Latin)
  if (code >= 0x0900 && code <= 0x097f) {
    return 0.72;
  }
  if ("ilI1.,:;'|!".includes(ch)) return 0.34;
  if ("mwMWQG@#%".includes(ch)) return 0.85;
  if (ch >= "A" && ch <= "Z") return 0.68;
  return 0.54;
}

/**
 * Deterministic Unicode word-wrapper estimating actual glyph advance widths
 * rather than naive character counts so English, Roman Hindi & Devanagari never clip.
 */
export function wrapComicText(
  text: string,
  boxWidthPx: number,
  fontSizePx: number
): { lines: string[]; requiredHeightPx: number } {
  const paddingX = Math.max(18, fontSizePx * 1.1);
  const availW = Math.max(40, boxWidthPx - paddingX * 2);
  const paragraphs = (text || "").split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    let currentW = 0;

    for (const word of words) {
      let wordW = 0;
      for (const ch of word) wordW += charWidthUnits(ch) * fontSizePx;
      const spaceW = 0.32 * fontSizePx;

      if (current && currentW + spaceW + wordW <= availW) {
        current += " " + word;
        currentW += spaceW + wordW;
      } else if (!current && wordW <= availW) {
        current = word;
        currentW = wordW;
      } else if (!current && wordW > availW) {
        // Hard-break ultra-long token cleanly
        let chunk = "";
        let chunkW = 0;
        for (const ch of word) {
          const cw = charWidthUnits(ch) * fontSizePx;
          if (chunk && chunkW + cw > availW) {
            lines.push(chunk);
            chunk = ch;
            chunkW = cw;
          } else {
            chunk += ch;
            chunkW += cw;
          }
        }
        current = chunk;
        currentW = chunkW;
      } else {
        lines.push(current);
        current = word;
        currentW = wordW;
      }
    }
    if (current) lines.push(current);
  }

  const lineHeight = Math.round(fontSizePx * 1.28);
  const padY = Math.max(16, fontSizePx * 0.9);
  const requiredHeightPx = Math.max(
    lineHeight + padY * 2,
    lines.length * lineHeight + padY * 2
  );
  return { lines, requiredHeightPx };
}

/**
 * Check dialogue boxes for overlaps, out-of-page bounds, or clipped text.
 */
export function detectTextCollisions(
  textObjects: ComicTextObjectDTO[],
  pageWidth: number,
  pageHeight: number
): BubbleCollisionWarning[] {
  const warnings: BubbleCollisionWarning[] = [];
  const scale = pageWidth / 1200;

  for (let i = 0; i < textObjects.length; i++) {
    const a = textObjects[i];
    if (a.x < 0.01 || a.y < 0.01 || a.x + a.width > 0.99 || a.y + a.height > 0.99) {
      warnings.push({
        textObjectId: a.id,
        reason: "out_of_bounds",
        message: `"${a.content.slice(0, 22)}" approaches or exceeds page safe border.`,
      });
    }

    const wrapped = wrapComicText(
      a.content,
      a.width * pageWidth,
      Math.max(12, a.fontSize * scale)
    );
    if (wrapped.requiredHeightPx > a.height * pageHeight + 8) {
      warnings.push({
        textObjectId: a.id,
        reason: "text_overflow",
        message: `"${a.content.slice(0, 22)}" needs ~${Math.round(wrapped.requiredHeightPx)}px height (box is ${Math.round(a.height * pageHeight)}px).`,
      });
    }

    for (let j = i + 1; j < textObjects.length; j++) {
      const b = textObjects[j];
      const overlapX = a.x < b.x + b.width - 0.01 && a.x + a.width - 0.01 > b.x;
      const overlapY = a.y < b.y + b.height - 0.01 && a.y + a.height - 0.01 > b.y;
      if (overlapX && overlapY) {
        warnings.push({
          textObjectId: a.id,
          reason: "overlap",
          message: `"${a.content.slice(0, 18)}" overlaps another lettering element.`,
        });
      }
    }
  }

  return warnings;
}

export type ReadingDirection = "ltr" | "rtl";

export type DimensionPreset =
  | "digital_portrait"
  | "us_comic"
  | "manga_b5"
  | "print_us_trade"
  | "custom";

export const DIMENSION_PRESETS: Record<
  Exclude<DimensionPreset, "custom">,
  { label: string; width: number; height: number; printNotes: string }
> = {
  digital_portrait: {
    label: "Digital Portrait (1200×1800)",
    width: 1200,
    height: 1800,
    printNotes: "Standard 2:3 digital reader format (sRGB PNG/PDF).",
  },
  us_comic: {
    label: "US Comic Standard (1350×2050)",
    width: 1350,
    height: 2050,
    printNotes: "6.625×10.25 in proportion (RGB; add 0.125 in margin safe zone for print).",
  },
  manga_b5: {
    label: "Manga B5 Tankobon (1260×1780)",
    width: 1260,
    height: 1780,
    printNotes: "JIS B5 vertical proportion (compatible with LTR or RTL).",
  },
  print_us_trade: {
    label: "Print High-Res RGB (1650×2550)",
    width: 1650,
    height: 2550,
    printNotes: "sRGB 300-equivalent layout at 5.5×8.5 ratio; external CMYK prepress conversion required for offset press.",
  },
};

export type ComicLayoutId =
  | "splash_1"
  | "two_horizontal"
  | "three_horizontal"
  | "grid_4"
  | "grid_6"
  | "cinematic_top_4"
  | "hero_left_3"
  | "action_asymmetric_4"
  | "vertical_strips_3"
  | "spread_6";

export type ComicTextType =
  | "speech_bubble"
  | "thought_bubble"
  | "narration_box"
  | "caption_box"
  | "sfx"
  | "whisper_bubble"
  | "shout_bubble";

export type ComicTailDirection =
  | "bottom_left"
  | "bottom_right"
  | "top_left"
  | "top_right"
  | "left"
  | "right"
  | "none";

export interface ComicPanelRect {
  panelOrder: number;
  x: number; // pixel x on page canvas
  y: number; // pixel y on page canvas
  w: number; // pixel width
  h: number; // pixel height
}

export interface ComicPanelDTO {
  id: string;
  pageId: string;
  issueId: string;
  panelOrder: number;
  description: string;
  visualObjective: string;
  cameraFraming: string;
  cameraAngle: string;
  characterIds: string[];
  costumeOverridesJson?: string | null;
  environmentDesc: string;
  actions: string;
  expressions: string;
  lighting: string;
  compositionNotes: string;
  continuityNotes: string;
  preferredSize: string;
  prompt: string;
  activeAssetId?: string | null;
  cropX: number;
  cropY: number;
  cropScale: number;
  qualityStatus: "unchecked" | "passed" | "needs_review" | "failed";
  qualityNotes?: string | null;
  status: string;
  assets?: Array<{
    id: string;
    assetVersion: number;
    isActive: number;
    isApproved: number;
    status: string;
    prompt: string;
    fileUrl: string | null;
    sourceType: string;
    modelProvider?: string | null;
    modelId?: string | null;
    referenceAssetIds?: string[] | null;
  }>;
}

export interface ComicTextObjectDTO {
  id: string;
  panelId?: string | null;
  pageId: string;
  issueId: string;
  type: ComicTextType;
  speakerCharacterId?: string | null;
  speakerName?: string | null;
  content: string;
  x: number; // normalized 0..1 of page canvas width
  y: number; // normalized 0..1 of page canvas height
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  fontFamily: string;
  fontSize: number; // px relative to 1200w
  textAlign: "left" | "center" | "right";
  bgColor: string;
  borderColor: string;
  textColor: string;
  tailDirection: ComicTailDirection;
  tailTargetX?: number | null;
  tailTargetY?: number | null;
  layerOrder: number;
  readingOrder: number;
}

export interface ComicPageDTO {
  id: string;
  issueId: string;
  projectId: string;
  pageNumber: number;
  pageType: "story" | "splash" | "spread" | "credits";
  title: string;
  purpose: string;
  beatSummary: string;
  pacing: "slow_emotional" | "balanced" | "fast_action" | "splash" | "spread";
  layoutId: string;
  gutterPx: number;
  borderPx: number;
  backgroundColor: string;
  renderedImageUrl?: string | null;
  status: string;
  panels: ComicPanelDTO[];
  textObjects: ComicTextObjectDTO[];
}

export interface ComicCoverTypography {
  fontStyle?: "impact_bold" | "classic_serif" | "cyber_sans";
  titleColor?: string;
  accentColor?: string;
  layout?: "top_banner" | "cinematic_center" | "bottom_dramatic";
}

export interface ComicCoverDTO {
  id: string;
  issueId: string;
  versionNum: number;
  titleText: string;
  subtitleText: string;
  issueBadgeText: string;
  characterIds: string[];
  prompt: string;
  artworkUrl: string | null;
  renderedCoverUrl?: string | null;
  sourceType: string;
  typographyJson: ComicCoverTypography;
  isActive: number;
  isApproved: number;
}

export interface BubbleCollisionWarning {
  textObjectId: string;
  reason: "overlap" | "out_of_bounds" | "text_overflow";
  message: string;
}

import type { SupportedLanguage } from "@/lib/language";

export interface CreativeSuggestionItem {
  id: string;
  category: "twist" | "conflict" | "emotion" | "world" | "cliffhanger";
  title: string;
  description: string;
  rationale: string;
  impactPreview: string;
  status: "pending" | "accepted" | "rejected" | "edited";
}

export interface WorldBibleDTO {
  id: string;
  projectId: string;
  universeName: string;
  architecturalStyle: string;
  landscape: string;
  atmosphere: string;
  lighting: string;
  timeOfDay: string;
  dominantColors: string;
  techOrMagic: string;
  hazards: string;
  storyRelevance: string;
  visualMotifs: string[];
  referenceImageUrl?: string | null;
}

export type StorybookBlockType =
  | "hero_illustration"
  | "narration"
  | "character_intro"
  | "full_illustration"
  | "panel_sequence_2"
  | "panel_sequence_3"
  | "action_panel"
  | "dialogue_sequence"
  | "dramatic_reveal"
  | "closing_illustration";

export interface StorybookDialogueLine {
  speaker: string;
  text: string;
  type: "speech" | "thought" | "caption";
}

export interface StorybookVersionEntry {
  version: number;
  imageUrl: string;
  sourceType: "generated" | "uploaded" | "mocked";
  prompt: string;
  modelProvider?: string | null;
  modelId?: string | null;
  createdAt: string;
}

export interface StorybookPanelSlot {
  panelOrder: number;
  prompt: string;
  caption: string;
  cameraAngle: string;
  characterIds: string[];
  dialogueLines: StorybookDialogueLine[];
  imageUrl: string | null;
  versions: StorybookVersionEntry[];
}

export interface StorybookBlockDTO {
  id: string;
  chapterId: string;
  bookId: string;
  projectId: string;
  blockOrder: number;
  blockType: StorybookBlockType;
  title: string;
  textContent: string;
  caption: string;
  dialogueJson: StorybookDialogueLine[];
  characterIds: string[];
  worldId?: string | null;
  visualPrompt: string;
  cameraAngle: string;
  mood: string;
  panelCount: number;
  panelsJson: StorybookPanelSlot[];
  imageUrl?: string | null;
  versionsJson: StorybookVersionEntry[];
  qualityStatus: "unchecked" | "passed" | "needs_review" | "failed";
  qualityNotes: string[];
  status: string;
}

export interface StorybookChapterDTO {
  id: string;
  bookId: string;
  projectId: string;
  chapterOrder: number;
  heading: string;
  summary: string;
  blocks: StorybookBlockDTO[];
}

export interface StorybookQualityCheckItem {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface StorybookQualityReport {
  overallStatus: "passed" | "needs_review";
  checkedAt: string;
  checks: StorybookQualityCheckItem[];
  flaggedBlockIds: string[];
}

export interface StorybookDocumentDTO {
  id: string;
  projectId: string;
  storyVersionId?: string | null;
  title: string;
  subtitle: string;
  language: SupportedLanguage;
  visualStyle: string;
  status: string;
  coverImageUrl?: string | null;
  coverCaption: string;
  creditsText: string;
  qcReportJson: StorybookQualityReport | Record<string, never>;
  latestPdfUrl?: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface StorybookCharacterRef {
  id: string;
  name: string;
  role: string;
  universeName: string;
  referenceImage?: string | null;
}

export interface StorybookBundleDTO {
  document: StorybookDocumentDTO;
  chapters: StorybookChapterDTO[];
  worlds: WorldBibleDTO[];
  characters: StorybookCharacterRef[];
}

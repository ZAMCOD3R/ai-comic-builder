import type { SupportedLanguage } from "@/lib/language";

export type CreationMode = "storyboard" | "theory_to_comic";

export type TheoryWorkflowStage =
  | "theory"
  | "analysis"
  | "story_draft"
  | "story_approved"
  | "character_bible"
  | "character_sheets"
  | "ready_for_comic_planning";

export type CharacterRole =
  | "main_hero"
  | "main_villain"
  | "supporting_hero"
  | "supporting_villain"
  | "neutral"
  | "background"
  | "custom";

export type CharacterApprovalStatus =
  | "not_started"
  | "draft"
  | "generating"
  | "ready_for_review"
  | "approved"
  | "revision_needed"
  | "failed";

export type CharacterSheetViewType =
  | "master_portrait"
  | "full_body_front"
  | "full_body_side"
  | "full_body_back"
  | "three_quarter"
  | "face_closeup"
  | "expression_sheet"
  | "costume_ref"
  | "action_pose"
  | "composite_sheet"
  | "manual_upload";

export interface TheoryInputRecord {
  id: string;
  projectId: string;
  title: string;
  rawTheory: string;
  genre: string;
  tone: string;
  visualStyle: string;
  storyLength: string;
  language: SupportedLanguage;
  referenceImageUrl: string;
  universeNotes: string;
  characterNotes: string;
  additionalInstructions: string;
  rawTheoryHash: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface TheoryUniverse {
  id: string;
  name: string;
  description: string;
  rules: string[];
  source: "user_stated" | "ai_suggested";
}

export interface TheoryEntity {
  name: string;
  aliases: string[];
  universe: string;
  role: CharacterRole;
  faction: string;
  motivation: string;
  isNewCharacter: boolean;
  source: "user_stated" | "ai_suggested";
}

export interface TheoryFaction {
  name: string;
  universe: string;
  goal: string;
  source: "user_stated" | "ai_suggested";
}

export interface TheoryRelationship {
  characterA: string;
  characterB: string;
  relationType: string;
  description: string;
  source: "user_stated" | "ai_suggested";
}

export interface TheoryFactVsSuggestion {
  item: string;
  category: "premise" | "universe" | "character" | "conflict" | "rule" | "ending";
  editableNote?: string;
}

export interface TheoryAnalysisPayload {
  title?: string;
  premise: string;
  mainConflict: string;
  genreTags: string[];
  toneTags: string[];
  universes: TheoryUniverse[];
  entities: TheoryEntity[];
  factions: TheoryFaction[];
  locations: Array<{ name: string; universe: string; description: string }>;
  relationships: TheoryRelationship[];
  themes: string[];
  plotBeats: Array<{ beat: string; stakes: string; source: "user_stated" | "ai_suggested" }>;
  visualRequirements: {
    artStyle: string;
    paletteMood: string;
    lightingDirection: string;
    keyMotifs: string[];
  };
  ambiguities: Array<{ question: string; defaultProposal: string }>;
  userFacts: TheoryFactVsSuggestion[];
  aiSuggestions: TheoryFactVsSuggestion[];
  creativeSuggestions?: import("@/lib/storybook/types").CreativeSuggestionItem[];
  timelineAssumptions: string[];
}

export interface StoryMotivation {
  character: string;
  universe: string;
  goal: string;
  internalConflict: string;
  source: "user_stated" | "ai_suggested";
}

export interface StoryStructure {
  beginning: string;
  middle: string;
  climax: string;
  resolution: string;
}

export interface StoryPlotBeat {
  order: number;
  title: string;
  summary: string;
  stakes: string;
  source: "user_stated" | "ai_suggested";
}

export interface StoryEmotionalBeat {
  stage: string;
  emotion: string;
  tensionLevel: number; // 1-10
  driver: string;
}

export interface StoryVisualDirection {
  artStyle: string;
  colorPalette: string;
  cameraLanguage: string;
  atmosphere: string;
  universeContrastNotes: string;
}

export interface StoryIssueBeat {
  issueNumber: number;
  title: string;
  summary: string;
  keyScenes: string[];
}

export interface StoryFoundationPayload {
  title: string;
  logline: string;
  premise: string;
  synopsis: string;
  storyWorld: string;
  centralConflict: string;
  characterMotivations: StoryMotivation[];
  storyStructure: StoryStructure;
  plotBeats: StoryPlotBeat[];
  emotionalArc: StoryEmotionalBeat[];
  visualDirection: StoryVisualDirection;
  issueOutline: StoryIssueBeat[];
}

export interface CharacterBible {
  identity: {
    name: string;
    alias: string;
    universe: string;
    faction: string;
    role: CharacterRole;
    customRole?: string;
    approximateAge: string;
    biography: string;
  };
  personality: {
    traits: string[];
    goals: string;
    motivations: string;
    fears: string;
    strengths: string;
    weaknesses: string;
    emotionalBehavior: string;
    dialogueStyle: string;
  };
  visualIdentity: {
    faceDescription: string;
    hairDetails: string;
    eyeDetails: string;
    skinTone: string;
    bodyProportions: string;
    heightBuild: string;
    distinguishingFeatures: string;
    costumeDescription: string;
    costumeMaterials: string;
    colorPalette: string;
    accessories: string;
    weaponsOrTools: string;
    artStyle: string;
  };
  storyInfo: {
    powersAndAbilities: string;
    limitations: string;
    relationshipsSummary: string;
    personalConflicts: string;
    storyArc: string;
    universeDifferences: string;
  };
}

export interface CharacterAssetRecord {
  id: string;
  characterId: string;
  projectId: string;
  viewType: CharacterSheetViewType;
  costumeId?: string | null;
  assetVersion: number;
  isActive: number;
  isMaster: number;
  approvalStatus: "draft" | "approved" | "rejected";
  status: "pending" | "generating" | "completed" | "failed";
  prompt: string;
  fileUrl: string | null;
  sourceType: "generated" | "uploaded" | "composed" | "mocked";
  modelProvider?: string | null;
  modelId?: string | null;
  meta?: Record<string, unknown> | null;
  createdAt?: Date | string;
}

export interface ReconciliationCandidate {
  extractedName: string;
  extractedUniverse: string;
  extractedRole: CharacterRole;
  existingCharacterId: string;
  existingCharacterName: string;
  existingUniverse: string;
  reason: string;
  candidatePayload: Record<string, unknown>;
}

export interface WorkflowStatusSummary {
  stage: TheoryWorkflowStage;
  hasTheory: boolean;
  theoryIsStaleComparedToAnalysis: boolean;
  hasAnalysis: boolean;
  hasStoryDraft: boolean;
  hasApprovedStory: boolean;
  approvedStoryEditedSinceApproval: boolean;
  characterCount: number;
  approvedCharacterCount: number;
  staleCharacterCount: number;
  readyForComicPlanning: boolean;
  blockingReasons: string[];
}

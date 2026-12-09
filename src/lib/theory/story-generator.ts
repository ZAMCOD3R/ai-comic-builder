import type { AIProvider } from "@/lib/ai/types";
import type {
  StoryFoundationPayload,
  TheoryAnalysisPayload,
  TheoryInputRecord,
} from "./types";
import { extractJsonPayload, validateStoryFoundationJson } from "./validators";
import { db } from "@/lib/db";
import { storyFoundations } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { buildLanguagePromptDirective } from "@/lib/language";

export const STORY_FOUNDATION_SYSTEM_PROMPT = `You are a master comic-book showrunner and narrative architect.
Using the user's original theory and validated structured analysis, create a rich, cohesive, cause-and-effect comic Story Foundation.

RULES:
1. Honor all userFacts and keep universes separated exactly as defined (e.g. Universe X vs Universe Y).
2. Make character actions driven by clear motivations and escalating stakes — never random unrelated fights.
3. For multiverse incursion plots, clearly describe incursion mechanics while marking AI-invented details as "source": "ai_suggested".
4. Do NOT write full screenplay scripts or hundreds of panel dialogues; build an editable comic foundation suitable for later planning.
5. Output ONLY valid JSON matching the schema below.

JSON SCHEMA:
{
  "title": "string",
  "logline": "1-2 sentence comic logline",
  "premise": "concise fictional setup",
  "synopsis": "complete cohesive narrative overview",
  "storyWorld": "universe rules, key locations, factions, history",
  "centralConflict": "opposing goals and why each side fights",
  "characterMotivations": [{ "character": "string", "universe": "string", "goal": "string", "internalConflict": "string", "source": "user_stated|ai_suggested" }],
  "storyStructure": { "beginning": "string", "middle": "string", "climax": "string", "resolution": "string" },
  "plotBeats": [{ "order": 1, "title": "string", "summary": "string", "stakes": "string", "source": "user_stated|ai_suggested" }],
  "emotionalArc": [{ "stage": "string", "emotion": "string", "tensionLevel": 7, "driver": "string" }],
  "visualDirection": { "artStyle": "string", "colorPalette": "string", "cameraLanguage": "string", "atmosphere": "string", "universeContrastNotes": "string" },
  "issueOutline": [{ "issueNumber": 1, "title": "string", "summary": "string", "keyScenes": ["string"] }]
}`;

export type RegeneratableStorySection =
  | "all"
  | "logline"
  | "synopsis"
  | "storyWorld"
  | "centralConflict"
  | "storyStructure"
  | "plotBeats"
  | "emotionalArc"
  | "visualDirection"
  | "issueOutline";

export async function generateStoryFoundationWithAI(params: {
  ai: AIProvider;
  theory: TheoryInputRecord;
  analysis: TheoryAnalysisPayload;
  analysisId: string;
  existingDraft?: StoryFoundationPayload | null;
  section?: RegeneratableStorySection;
}) {
  const section = params.section || "all";
  const isPartial = section !== "all" && Boolean(params.existingDraft);

  const userPrompt = [
    buildLanguagePromptDirective(params.theory.language),
    `Original Theory Title: ${params.theory.title}`,
    `Genre / Tone / Visual Style / Length: ${params.theory.genre} | ${params.theory.tone} | ${params.theory.visualStyle} | ${params.theory.storyLength}`,
    `Original Theory:\n${params.theory.rawTheory}`,
    `\nValidated Theory Analysis:\n${JSON.stringify(params.analysis, null, 2)}`,
    isPartial
      ? `\nCURRENT DRAFT FOUNDATION (preserve all unrelated sections, regenerate ONLY "${section}" cleanly):\n${JSON.stringify(params.existingDraft, null, 2)}\nReturn the complete JSON object with only "${section}" refreshed and other sections preserved.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await params.ai.generateText(userPrompt, {
    systemPrompt: STORY_FOUNDATION_SYSTEM_PROMPT,
    temperature: 0.45,
    maxTokens: 8192,
    responseFormat: "json",
  });

  const validated = validateStoryFoundationJson(extractJsonPayload(raw));

  // If selective regeneration was requested, preserve untouched approved/edited fields explicitly
  const finalPayload: StoryFoundationPayload = isPartial && params.existingDraft
    ? {
        ...params.existingDraft,
        [section]: validated[section as keyof StoryFoundationPayload],
      }
    : validated;

  if (!finalPayload.title) {
    finalPayload.title = params.theory.title || "Untitled Comic";
  }

  const latestVersions = await db
    .select({ versionNum: storyFoundations.versionNum })
    .from(storyFoundations)
    .where(eq(storyFoundations.projectId, params.theory.projectId))
    .orderBy(desc(storyFoundations.versionNum))
    .limit(1);

  const nextNum = (latestVersions[0]?.versionNum ?? 0) + 1;
  const now = new Date();
  const [saved] = await db
    .insert(storyFoundations)
    .values({
      id: genId(),
      projectId: params.theory.projectId,
      versionNum: nextNum,
      label: isPartial ? `v${nextNum} (${section})` : `v${nextNum}`,
      status: "draft",
      sourceAnalysisId: params.analysisId,
      title: finalPayload.title,
      logline: finalPayload.logline,
      premise: finalPayload.premise,
      synopsis: finalPayload.synopsis,
      storyWorld: finalPayload.storyWorld,
      centralConflict: finalPayload.centralConflict,
      characterMotivations: finalPayload.characterMotivations,
      storyStructure: finalPayload.storyStructure,
      plotBeats: finalPayload.plotBeats,
      emotionalArc: finalPayload.emotionalArc,
      visualDirection: finalPayload.visualDirection,
      issueOutline: finalPayload.issueOutline,
      editedAfterApproval: 0,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return saved;
}

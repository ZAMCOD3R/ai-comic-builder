import type { AIProvider } from "@/lib/ai/types";
import type { TheoryInputRecord } from "./types";
import {
  extractJsonPayload,
  hashTheoryInput,
  validateTheoryAnalysisJson,
} from "./validators";
import { db } from "@/lib/db";
import { theoryAnalyses } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import { buildLanguagePromptDirective } from "@/lib/language";

export const THEORY_ANALYSIS_SYSTEM_PROMPT = `You are an elite comic story development architect and narrative intelligence engine.
Analyze the user's raw theory in the selected content language (English, Telugu, or Roman Hindi) and transform it into a precise, structured JSON blueprint.

CRITICAL RULES:
1. Preserve distinct fictional universes separately (e.g., "Universe X" and "Universe Y" remain distinct entries in "universes" unless the user explicitly merged them).
2. Do NOT merge distinct characters or aliases arbitrarily.
3. Explicitly separate established USER FACTS ("source": "user_stated", listed in "userFacts") from AI creative proposals/fill-ins ("source": "ai_suggested", listed in "aiSuggestions").
4. Never invent changes that contradict the user's stated ending, conflict, or character motivations.
5. Do NOT treat organizations/factions as individual characters; place them in "factions".
6. Output ONLY valid raw JSON matching the schema below (no markdown prose outside JSON).

REQUIRED JSON SCHEMA:
{
  "title": "string",
  "premise": "string",
  "mainConflict": "string",
  "genreTags": ["string"],
  "toneTags": ["string"],
  "universes": [{ "id": "string", "name": "string", "description": "string", "rules": ["string"], "source": "user_stated|ai_suggested" }],
  "entities": [{ "name": "string", "aliases": ["string"], "universe": "string", "role": "main_hero|main_villain|supporting_hero|supporting_villain|neutral|background|custom", "faction": "string", "motivation": "string", "isNewCharacter": false, "source": "user_stated|ai_suggested" }],
  "factions": [{ "name": "string", "universe": "string", "goal": "string", "source": "user_stated|ai_suggested" }],
  "locations": [{ "name": "string", "universe": "string", "description": "string" }],
  "relationships": [{ "characterA": "string", "characterB": "string", "relationType": "ally|rival|enemy|mentor|family|betrayal|neutral", "description": "string", "source": "user_stated|ai_suggested" }],
  "themes": ["string"],
  "plotBeats": [{ "beat": "string", "stakes": "string", "source": "user_stated|ai_suggested" }],
  "visualRequirements": { "artStyle": "string", "paletteMood": "string", "lightingDirection": "string", "keyMotifs": ["string"] },
  "ambiguities": [{ "question": "string", "defaultProposal": "string" }],
  "userFacts": [{ "item": "string", "category": "premise|universe|character|conflict|rule|ending" }],
  "aiSuggestions": [{ "item": "string", "category": "premise|universe|character|conflict|rule|ending", "editableNote": "string" }],
  "timelineAssumptions": ["string"]
}`;

export async function analyzeTheoryWithAI(params: {
  ai: AIProvider;
  theory: TheoryInputRecord;
  modelProvider?: string;
  modelId?: string;
}) {
  const { ai, theory } = params;
  const userPrompt = [
    buildLanguagePromptDirective(theory.language),
    `Project Title: ${theory.title || "Untitled Comic"}`,
    `Genre Preference: ${theory.genre}`,
    `Tone Preference: ${theory.tone}`,
    `Visual Style Preference: ${theory.visualStyle}`,
    `Target Length: ${theory.storyLength}`,
    theory.universeNotes ? `Universe Notes:\n${theory.universeNotes}` : "",
    theory.characterNotes ? `Character Notes:\n${theory.characterNotes}` : "",
    theory.additionalInstructions
      ? `Additional Instructions:\n${theory.additionalInstructions}`
      : "",
    `\nORIGINAL USER THEORY (SOURCE OF TRUTH):\n${theory.rawTheory}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const rawResponse = await ai.generateText(userPrompt, {
    systemPrompt: THEORY_ANALYSIS_SYSTEM_PROMPT,
    temperature: 0.35,
    maxTokens: 6144,
    responseFormat: "json",
  });

  const json = extractJsonPayload(rawResponse);
  const validated = validateTheoryAnalysisJson(json);
  const theoryHash = theory.rawTheoryHash || hashTheoryInput(theory.rawTheory);
  const now = new Date();
  const id = genId();

  const [saved] = await db
    .insert(theoryAnalyses)
    .values({
      id,
      projectId: theory.projectId,
      theoryId: theory.id,
      rawTheoryHash: theoryHash,
      premise: validated.premise,
      mainConflict: validated.mainConflict,
      genreTags: validated.genreTags,
      toneTags: validated.toneTags,
      universes: validated.universes,
      entities: validated.entities,
      factions: validated.factions,
      locations: validated.locations,
      relationships: validated.relationships,
      themes: validated.themes,
      plotBeats: validated.plotBeats,
      visualRequirements: validated.visualRequirements,
      ambiguities: validated.ambiguities,
      userFacts: validated.userFacts,
      aiSuggestions: validated.aiSuggestions,
      modelProvider: params.modelProvider || "",
      modelId: params.modelId || "",
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return { record: saved, parsed: validated };
}

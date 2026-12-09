import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { storyFoundations, theoryAnalyses, theoryInputs } from "@/lib/db/schema";
import type { AIProvider } from "@/lib/ai/types";
import { extractJsonPayload, validateStoryFoundationJson } from "@/lib/theory/validators";
import { buildLanguagePromptDirective, normalizeLanguage } from "@/lib/language";
import { id as genId } from "@/lib/id";
import type { CreativeSuggestionItem } from "./types";

const SUGGESTION_SYSTEM_PROMPT = `You are a veteran Comic Book Story Editor & Creative Development Partner.
Given a user's original comic theory and structured analysis, propose 4 to 5 targeted, high-impact creative enhancements.

STRICT RULES:
1. NEVER contradict or overwrite any explicit fact stated by the user in their theory or userFacts.
2. Tie every suggestion directly to the user's specific premise, characters, and universes — NO generic filler advice.
3. Explain why the suggestion elevates emotional stakes, villain depth, or visual climax.
4. Output ONLY valid JSON:
{
  "suggestions": [
    {
      "category": "twist|conflict|emotion|world|cliffhanger",
      "title": "Short headline (3-7 words)",
      "description": "Concrete narrative addition the user can accept",
      "rationale": "Why it makes the story stronger emotionally or visually",
      "impactPreview": "How it changes the confrontation or ending"
    }
  ]
}`;

export async function generateCreativeSuggestionsWithAI(params: {
  ai: AIProvider;
  projectId: string;
  language?: string;
}): Promise<CreativeSuggestionItem[]> {
  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, params.projectId));
  if (!theory) {
    throw new Error("Save your theory idea first before generating creative suggestions.");
  }

  const [analysis] = await db
    .select()
    .from(theoryAnalyses)
    .where(eq(theoryAnalyses.projectId, params.projectId))
    .orderBy(desc(theoryAnalyses.createdAt))
    .limit(1);

  const lang = normalizeLanguage(params.language || theory.language);
  const prompt = [
    buildLanguagePromptDirective(lang),
    `Title: ${theory.title}`,
    `Original User Theory (Source of Truth — DO NOT CONTRADICT):\n${theory.rawTheory}`,
    analysis
      ? `Premise: ${analysis.premise}\nMain Conflict: ${analysis.mainConflict}\nUser Stated Facts: ${JSON.stringify(analysis.userFacts || [])}\nEntities: ${JSON.stringify(analysis.entities || [])}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  let items: Array<Record<string, unknown>> = [];
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await params.ai.generateText(
        attempt === 0 ? prompt : `${prompt}\n\nIMPORTANT: Return COMPLETE valid JSON with top-level "suggestions" array (keep descriptions concise, 1-2 sentences each).`,
        {
          systemPrompt: SUGGESTION_SYSTEM_PROMPT,
          temperature: attempt === 0 ? 0.55 : 0.3,
          maxTokens: 8192,
          responseFormat: "json",
        }
      );
      const parsed = extractJsonPayload<{ suggestions?: Array<Record<string, unknown>> }>(raw);
      items = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];
      if (items.length > 0) break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (items.length === 0) {
    throw lastErr instanceof Error ? lastErr : new Error("AI returned zero creative suggestions");
  }

  const normalized: CreativeSuggestionItem[] = items.slice(0, 6).map((item, idx) => {
    const catRaw = String(item.category || "twist");
    const category = (
      ["twist", "conflict", "emotion", "world", "cliffhanger"].includes(catRaw)
        ? catRaw
        : "twist"
    ) as CreativeSuggestionItem["category"];
    return {
      id: `sug_${genId()}_${idx}`,
      category,
      title: String(item.title || `Suggestion ${idx + 1}`).trim(),
      description: String(item.description || "").trim(),
      rationale: String(item.rationale || "").trim(),
      impactPreview: String(item.impactPreview || "").trim(),
      status: "pending",
    };
  });

  if (analysis) {
    await db
      .update(theoryAnalyses)
      .set({ creativeSuggestions: normalized, updatedAt: new Date() })
      .where(eq(theoryAnalyses.id, analysis.id));
  }

  return normalized;
}

export async function applyAcceptedSuggestionsToStory(params: {
  ai: AIProvider;
  projectId: string;
  language?: string;
}) {
  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, params.projectId));
  const [analysis] = await db
    .select()
    .from(theoryAnalyses)
    .where(eq(theoryAnalyses.projectId, params.projectId))
    .orderBy(desc(theoryAnalyses.createdAt))
    .limit(1);
  const [latestStory] = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.projectId, params.projectId))
    .orderBy(desc(storyFoundations.versionNum))
    .limit(1);

  if (!theory || !latestStory) {
    throw new Error("Generate an initial Story Foundation before merging suggestions.");
  }

  const suggestions = ((analysis?.creativeSuggestions as CreativeSuggestionItem[]) || []);
  const accepted = suggestions.filter((s) => s.status === "accepted" || s.status === "edited");
  const rejected = suggestions.filter((s) => s.status === "rejected");

  if (accepted.length === 0) {
    return latestStory;
  }

  const lang = normalizeLanguage(params.language || theory.language);
  const mergePrompt = [
    buildLanguagePromptDirective(lang),
    `Integrate the ACCEPTED creative suggestions below cleanly into the Story Foundation JSON while strictly preserving all original user theory facts.`,
    `DO NOT re-introduce any REJECTED ideas.`,
    `Original User Theory:\n${theory.rawTheory}`,
    `ACCEPTED SUGGESTIONS:\n${accepted.map((s) => `- [${s.title}]: ${s.description} (Impact: ${s.impactPreview})`).join("\n")}`,
    rejected.length > 0
      ? `REJECTED SUGGESTIONS (DO NOT INCLUDE):\n${rejected.map((s) => `- ${s.title}`).join("\n")}`
      : "",
    `CURRENT STORY FOUNDATION JSON:\n${JSON.stringify({
      title: latestStory.title,
      logline: latestStory.logline,
      premise: latestStory.premise,
      synopsis: latestStory.synopsis,
      storyWorld: latestStory.storyWorld,
      centralConflict: latestStory.centralConflict,
      characterMotivations: latestStory.characterMotivations,
      storyStructure: latestStory.storyStructure,
      plotBeats: latestStory.plotBeats,
      emotionalArc: latestStory.emotionalArc,
      visualDirection: latestStory.visualDirection,
      issueOutline: latestStory.issueOutline,
    })}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await params.ai.generateText(mergePrompt, {
    systemPrompt:
      "You are a master comic showrunner. Output ONLY valid updated Story Foundation JSON matching the exact schema provided in CURRENT STORY FOUNDATION JSON.",
    temperature: 0.45,
    maxTokens: 6144,
    responseFormat: "json",
  });

  const validated = validateStoryFoundationJson(extractJsonPayload(raw));
  const nextVer = latestStory.versionNum + 1;
  const newId = genId();
  const now = new Date();

  await db.insert(storyFoundations).values({
    id: newId,
    projectId: params.projectId,
    versionNum: nextVer,
    label: `v${nextVer} (with suggestions)`,
    status: "draft",
    sourceAnalysisId: analysis?.id ?? latestStory.sourceAnalysisId,
    title: validated.title || latestStory.title,
    logline: validated.logline,
    premise: validated.premise,
    synopsis: validated.synopsis,
    storyWorld: validated.storyWorld,
    centralConflict: validated.centralConflict,
    characterMotivations: validated.characterMotivations,
    storyStructure: validated.storyStructure,
    plotBeats: validated.plotBeats,
    emotionalArc: validated.emotionalArc,
    visualDirection: validated.visualDirection,
    issueOutline: validated.issueOutline,
    editedAfterApproval: 0,
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  });

  const [created] = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.id, newId));
  return created;
}

import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { storyFoundations, theoryAnalyses, theoryInputs, worldBibles } from "@/lib/db/schema";
import type { AIProvider } from "@/lib/ai/types";
import { extractJsonPayload } from "@/lib/theory/validators";
import { buildLanguagePromptDirective, normalizeLanguage } from "@/lib/language";
import { id as genId } from "@/lib/id";

const WORLD_BUILDER_PROMPT = `You are a Principal Comic Book Production Designer & Environment Concept Architect.
Build persistent, visually specific World Bibles for each distinct universe or major story setting.
Every world must specify concrete architecture, landscape, lighting, atmosphere, dominant palette, hazards, and visual motifs so illustrations stay cohesive across all chapters.

Output ONLY valid JSON:
{
  "worlds": [
    {
      "universeName": "Universe X / Neon Metropolis",
      "architecturalStyle": "Soaring neo-gothic glass skyscrapers pierced by hovering skyways",
      "landscape": "Elevated canyon of rain-slick boulevards and jagged spires",
      "atmosphere": "Crackling static fog illuminated by crimson dimensional fractures in the clouds",
      "lighting": "High-contrast cold cyan key light against magenta lightning rim glow",
      "timeOfDay": "Stormy Midnight",
      "dominantColors": "Deep Obsidian, Electric Cyan, Fracture Crimson",
      "techOrMagic": "Quantum web-conduits & reality anchor pylons",
      "hazards": "Localized gravity inversions tearing pavement fragments skyward",
      "storyRelevance": "Primary battleground where incursion threatens city collapse",
      "visualMotifs": ["Fractured glowing sky", "Floating rubble silhouettes", "Rain reflections"]
    }
  ]
}`;

export async function generateWorldBiblesWithAI(params: {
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
  const [story] = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.projectId, params.projectId))
    .orderBy(desc(storyFoundations.versionNum))
    .limit(1);

  if (!theory && !story) {
    throw new Error("Save a theory or story before generating World Bibles.");
  }

  const lang = normalizeLanguage(params.language || theory?.language);
  const prompt = [
    buildLanguagePromptDirective(lang),
    `Story Title: ${story?.title || theory?.title || "Comic Story"}`,
    story?.storyWorld ? `Story World Overview:\n${story.storyWorld}` : "",
    theory?.rawTheory ? `Original Theory:\n${theory.rawTheory}` : "",
    analysis?.universes ? `Detected Universes:\n${JSON.stringify(analysis.universes)}` : "",
    analysis?.locations ? `Locations:\n${JSON.stringify(analysis.locations)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  let parsed: { worlds?: Array<Record<string, unknown>> } | null = null;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await params.ai.generateText(
        attempt === 0 ? prompt : `${prompt}\n\nIMPORTANT: Return ONLY a valid JSON object matching { "worlds": [...] }.`,
        {
          systemPrompt: WORLD_BUILDER_PROMPT,
          temperature: attempt === 0 ? 0.45 : 0.2,
          maxTokens: 6144,
          responseFormat: "json",
        }
      );
      parsed = extractJsonPayload<{ worlds?: Array<Record<string, unknown>> }>(raw);
      if (Array.isArray(parsed?.worlds) && parsed.worlds.length > 0) break;
    } catch (err) {
      lastErr = err;
    }
  }
  const rawWorlds = Array.isArray(parsed?.worlds) ? parsed.worlds : [];
  if (rawWorlds.length === 0) {
    throw lastErr instanceof Error ? lastErr : new Error("World Builder returned zero universe entries.");
  }

  const now = new Date();
  const existingWorlds = await db
    .select()
    .from(worldBibles)
    .where(eq(worldBibles.projectId, params.projectId));
  const existingByName = new Map(
    existingWorlds.map((world) => [world.universeName.trim().toLocaleLowerCase(), world])
  );

  const inserted = db.transaction((tx) => {
    const rows = rawWorlds.slice(0, 6).map((w, idx) => {
      const universeName = String(w.universeName || `Universe ${idx + 1}`).trim();
      const existing = existingByName.get(universeName.toLocaleLowerCase());
      const wid = existing?.id ?? genId();
      const motifs = Array.isArray(w.visualMotifs)
        ? w.visualMotifs.map((m) => String(m)).filter(Boolean)
        : [];
      const row = {
        id: wid,
        projectId: params.projectId,
        universeName,
        architecturalStyle: String(w.architecturalStyle || ""),
        landscape: String(w.landscape || ""),
        atmosphere: String(w.atmosphere || ""),
        lighting: String(w.lighting || ""),
        timeOfDay: String(w.timeOfDay || "twilight"),
        dominantColors: String(w.dominantColors || ""),
        techOrMagic: String(w.techOrMagic || ""),
        hazards: String(w.hazards || ""),
        storyRelevance: String(w.storyRelevance || ""),
        visualMotifs: motifs,
        referenceImageUrl: existing?.referenceImageUrl ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      if (existing) {
        tx.update(worldBibles)
          .set({
            universeName: row.universeName,
            architecturalStyle: row.architecturalStyle,
            landscape: row.landscape,
            atmosphere: row.atmosphere,
            lighting: row.lighting,
            timeOfDay: row.timeOfDay,
            dominantColors: row.dominantColors,
            techOrMagic: row.techOrMagic,
            hazards: row.hazards,
            storyRelevance: row.storyRelevance,
            visualMotifs: row.visualMotifs,
            updatedAt: now,
          })
          .where(eq(worldBibles.id, existing.id))
          .run();
      } else {
        tx.insert(worldBibles).values(row).run();
      }
      return row;
    });
    return rows;
  });

  return inserted;
}

import crypto from "node:crypto";
import type {
  CharacterBible,
  CharacterRole,
  StoryFoundationPayload,
  TheoryAnalysisPayload,
} from "./types";

const VALID_ROLES = new Set<CharacterRole>([
  "main_hero",
  "main_villain",
  "supporting_hero",
  "supporting_villain",
  "neutral",
  "background",
  "custom",
]);

export function hashTheoryInput(text: string): string {
  return crypto.createHash("sha256").update((text || "").trim()).digest("hex").slice(0, 16);
}

export function normalizeRole(value: unknown): CharacterRole {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (VALID_ROLES.has(raw as CharacterRole)) return raw as CharacterRole;
  if (raw.includes("main") && raw.includes("hero")) return "main_hero";
  if (raw.includes("protagonist") || raw === "hero") return "main_hero";
  if (raw.includes("main") && (raw.includes("villain") || raw.includes("antagonist"))) {
    return "main_villain";
  }
  if (raw.includes("villain") || raw.includes("antagonist")) return "supporting_villain";
  if (raw.includes("support") && raw.includes("hero")) return "supporting_hero";
  if (raw.includes("neutral")) return "neutral";
  if (raw.includes("background") || raw.includes("minor") || raw.includes("referenced")) {
    return "background";
  }
  return "custom";
}

/**
 * Extract the outermost valid JSON object/array from an LLM response (handling markdown fences).
 */
export function extractJsonPayload<T = unknown>(rawText: string): T {
  const source = (rawText || "").trim();
  if (!source) {
    throw new Error("AI response was empty (expected JSON)");
  }

  const candidates: string[] = [];
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/gi);
  if (fenced) {
    for (const block of fenced) {
      candidates.push(block.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim());
    }
  }
  candidates.push(
    source.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim()
  );

  for (const cand of candidates) {
    const cleaned = cand.replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      const objStart = cleaned.indexOf("{");
      const objEnd = cleaned.lastIndexOf("}");
      const arrStart = cleaned.indexOf("[");
      const arrEnd = cleaned.lastIndexOf("]");
      if (objStart !== -1 && objEnd > objStart) {
        try {
          return JSON.parse(cleaned.slice(objStart, objEnd + 1)) as T;
        } catch { /* try next */ }
      }
      if (arrStart !== -1 && arrEnd > arrStart) {
        try {
          return JSON.parse(cleaned.slice(arrStart, arrEnd + 1)) as T;
        } catch { /* try next */ }
      }
    }
  }
  throw new Error(`AI response did not contain valid JSON (${source.slice(0, 120)})`);
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((item) => asString(item)).filter(Boolean);
}

function asSource(v: unknown): "user_stated" | "ai_suggested" {
  return v === "user_stated" ? "user_stated" : "ai_suggested";
}

export function validateTheoryAnalysisJson(raw: unknown): TheoryAnalysisPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Theory analysis output must be a JSON object");
  }
  const obj = raw as Record<string, unknown>;
  const premise = asString(obj.premise);
  const mainConflict = asString(obj.mainConflict || obj.centralConflict);
  if (!premise && !mainConflict) {
    throw new Error("Theory analysis output is missing required premise and mainConflict");
  }

  const universes = Array.isArray(obj.universes)
    ? obj.universes
        .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === "object"))
        .map((u, i) => ({
          id: asString(u.id, `universe_${i + 1}`),
          name: asString(u.name, `Universe ${i + 1}`),
          description: asString(u.description),
          rules: asStringArray(u.rules),
          source: asSource(u.source),
        }))
    : [];

  const entities = Array.isArray(obj.entities || obj.characters)
    ? ((obj.entities || obj.characters) as unknown[])
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
        .map((c) => ({
          name: asString(c.name),
          aliases: asStringArray(c.aliases),
          universe: asString(c.universe, universes[0]?.name || "Primary Universe"),
          role: normalizeRole(c.role),
          faction: asString(c.faction),
          motivation: asString(c.motivation),
          isNewCharacter: Boolean(c.isNewCharacter),
          source: asSource(c.source),
        }))
        .filter((c) => c.name.length > 0)
    : [];

  const factions = Array.isArray(obj.factions)
    ? obj.factions
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === "object"))
        .map((f) => ({
          name: asString(f.name),
          universe: asString(f.universe),
          goal: asString(f.goal),
          source: asSource(f.source),
        }))
        .filter((f) => f.name.length > 0)
    : [];

  const locations = Array.isArray(obj.locations)
    ? obj.locations
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === "object"))
        .map((l) => ({
          name: asString(l.name),
          universe: asString(l.universe),
          description: asString(l.description),
        }))
        .filter((l) => l.name.length > 0)
    : [];

  const relationships = Array.isArray(obj.relationships)
    ? obj.relationships
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
        .map((r) => ({
          characterA: asString(r.characterA),
          characterB: asString(r.characterB),
          relationType: asString(r.relationType, "rival"),
          description: asString(r.description),
          source: asSource(r.source),
        }))
        .filter((r) => r.characterA && r.characterB)
    : [];

  const plotBeats = Array.isArray(obj.plotBeats)
    ? obj.plotBeats
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === "object"))
        .map((b) => ({
          beat: asString(b.beat || b.summary),
          stakes: asString(b.stakes),
          source: asSource(b.source),
        }))
        .filter((b) => b.beat.length > 0)
    : [];

  const vr =
    obj.visualRequirements && typeof obj.visualRequirements === "object"
      ? (obj.visualRequirements as Record<string, unknown>)
      : {};

  const mapFactList = (arr: unknown) =>
    Array.isArray(arr)
      ? arr
          .map((x) => {
            if (typeof x === "string") {
              return { item: x.trim(), category: "premise" as const };
            }
            if (x && typeof x === "object") {
              const xo = x as Record<string, unknown>;
              const cat = asString(xo.category, "premise");
              const validCat = ["premise", "universe", "character", "conflict", "rule", "ending"].includes(cat)
                ? (cat as "premise" | "universe" | "character" | "conflict" | "rule" | "ending")
                : "premise";
              return {
                item: asString(xo.item || xo.statement || xo.text),
                category: validCat,
                editableNote: asString(xo.editableNote) || undefined,
              };
            }
            return null;
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x && x.item))
      : [];

  return {
    title: asString(obj.title) || undefined,
    premise: premise || mainConflict,
    mainConflict: mainConflict || premise,
    genreTags: asStringArray(obj.genreTags || obj.genre),
    toneTags: asStringArray(obj.toneTags || obj.tone),
    universes,
    entities,
    factions,
    locations,
    relationships,
    themes: asStringArray(obj.themes || obj.storyThemes),
    plotBeats,
    visualRequirements: {
      artStyle: asString(vr.artStyle),
      paletteMood: asString(vr.paletteMood),
      lightingDirection: asString(vr.lightingDirection),
      keyMotifs: asStringArray(vr.keyMotifs),
    },
    ambiguities: Array.isArray(obj.ambiguities)
      ? obj.ambiguities
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === "object"))
          .map((a) => ({
            question: asString(a.question),
            defaultProposal: asString(a.defaultProposal),
          }))
          .filter((a) => a.question.length > 0)
      : [],
    userFacts: mapFactList(obj.userFacts),
    aiSuggestions: mapFactList(obj.aiSuggestions),
    timelineAssumptions: asStringArray(obj.timelineAssumptions),
  };
}

export function validateStoryFoundationJson(raw: unknown): StoryFoundationPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Story foundation output must be a JSON object");
  }
  const obj = raw as Record<string, unknown>;
  const logline = asString(obj.logline);
  const synopsis = asString(obj.synopsis);
  const premise = asString(obj.premise);
  if (!logline && !synopsis) {
    throw new Error("Story foundation output missing logline and synopsis");
  }

  const ss =
    obj.storyStructure && typeof obj.storyStructure === "object"
      ? (obj.storyStructure as Record<string, unknown>)
      : {};
  const vd =
    obj.visualDirection && typeof obj.visualDirection === "object"
      ? (obj.visualDirection as Record<string, unknown>)
      : {};

  return {
    title: asString(obj.title),
    logline: logline || premise,
    premise: premise || logline,
    synopsis: synopsis || premise || logline,
    storyWorld: asString(obj.storyWorld),
    centralConflict: asString(obj.centralConflict),
    characterMotivations: Array.isArray(obj.characterMotivations)
      ? obj.characterMotivations
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
          .map((m) => ({
            character: asString(m.character),
            universe: asString(m.universe),
            goal: asString(m.goal),
            internalConflict: asString(m.internalConflict),
            source: asSource(m.source),
          }))
          .filter((m) => m.character.length > 0)
      : [],
    storyStructure: {
      beginning: asString(ss.beginning),
      middle: asString(ss.middle),
      climax: asString(ss.climax),
      resolution: asString(ss.resolution),
    },
    plotBeats: Array.isArray(obj.plotBeats)
      ? obj.plotBeats
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === "object"))
          .map((b, idx) => ({
            order: typeof b.order === "number" ? b.order : idx + 1,
            title: asString(b.title, `Beat ${idx + 1}`),
            summary: asString(b.summary),
            stakes: asString(b.stakes),
            source: asSource(b.source),
          }))
          .filter((b) => b.summary.length > 0)
      : [],
    emotionalArc: Array.isArray(obj.emotionalArc)
      ? obj.emotionalArc
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
          .map((e) => ({
            stage: asString(e.stage),
            emotion: asString(e.emotion),
            tensionLevel:
              typeof e.tensionLevel === "number"
                ? Math.min(10, Math.max(1, e.tensionLevel))
                : 5,
            driver: asString(e.driver),
          }))
          .filter((e) => e.stage.length > 0)
      : [],
    visualDirection: {
      artStyle: asString(vd.artStyle),
      colorPalette: asString(vd.colorPalette),
      cameraLanguage: asString(vd.cameraLanguage),
      atmosphere: asString(vd.atmosphere),
      universeContrastNotes: asString(vd.universeContrastNotes),
    },
    issueOutline: Array.isArray(obj.issueOutline)
      ? obj.issueOutline
          .filter((iss): iss is Record<string, unknown> => Boolean(iss && typeof iss === "object"))
          .map((iss, i) => ({
            issueNumber: typeof iss.issueNumber === "number" ? iss.issueNumber : i + 1,
            title: asString(iss.title, `Issue #${i + 1}`),
            summary: asString(iss.summary),
            keyScenes: asStringArray(iss.keyScenes),
          }))
          .filter((iss) => iss.title.length > 0)
      : [],
  };
}

export function buildDefaultCharacterBible(input?: Partial<CharacterBible> & { name?: string; universe?: string; role?: CharacterRole }): CharacterBible {
  return {
    identity: {
      name: input?.identity?.name || input?.name || "",
      alias: input?.identity?.alias || "",
      universe: input?.identity?.universe || input?.universe || "",
      faction: input?.identity?.faction || "",
      role: input?.identity?.role || input?.role || "supporting_hero",
      customRole: input?.identity?.customRole || "",
      approximateAge: input?.identity?.approximateAge || "Unknown",
      biography: input?.identity?.biography || "",
    },
    personality: {
      traits: input?.personality?.traits || [],
      goals: input?.personality?.goals || "",
      motivations: input?.personality?.motivations || "",
      fears: input?.personality?.fears || "",
      strengths: input?.personality?.strengths || "",
      weaknesses: input?.personality?.weaknesses || "",
      emotionalBehavior: input?.personality?.emotionalBehavior || "",
      dialogueStyle: input?.personality?.dialogueStyle || "",
    },
    visualIdentity: {
      faceDescription: input?.visualIdentity?.faceDescription || "",
      hairDetails: input?.visualIdentity?.hairDetails || "",
      eyeDetails: input?.visualIdentity?.eyeDetails || "",
      skinTone: input?.visualIdentity?.skinTone || "",
      bodyProportions: input?.visualIdentity?.bodyProportions || "",
      heightBuild: input?.visualIdentity?.heightBuild || "",
      distinguishingFeatures: input?.visualIdentity?.distinguishingFeatures || "",
      costumeDescription: input?.visualIdentity?.costumeDescription || "",
      costumeMaterials: input?.visualIdentity?.costumeMaterials || "",
      colorPalette: input?.visualIdentity?.colorPalette || "",
      accessories: input?.visualIdentity?.accessories || "",
      weaponsOrTools: input?.visualIdentity?.weaponsOrTools || "",
      artStyle: input?.visualIdentity?.artStyle || "",
    },
    storyInfo: {
      powersAndAbilities: input?.storyInfo?.powersAndAbilities || "",
      limitations: input?.storyInfo?.limitations || "",
      relationshipsSummary: input?.storyInfo?.relationshipsSummary || "",
      personalConflicts: input?.storyInfo?.personalConflicts || "",
      storyArc: input?.storyInfo?.storyArc || "",
      universeDifferences: input?.storyInfo?.universeDifferences || "",
    },
  };
}

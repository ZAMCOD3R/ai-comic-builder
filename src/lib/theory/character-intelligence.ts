import { db } from "@/lib/db";
import {
  characterRelations,
  characters,
  projects,
  storyFoundations,
  theoryInputs,
} from "@/lib/db/schema";
import type { AIProvider } from "@/lib/ai/types";
import { and, eq } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import {
  buildDefaultCharacterBible,
  extractJsonPayload,
  normalizeRole,
} from "./validators";
import type {
  CharacterBible,
  CharacterRole,
  ReconciliationCandidate,
} from "./types";

export const THEORY_CHARACTER_EXTRACT_PROMPT = `You are a Principal Comic Character Architect and Visual Bible Designer.
Extract every narratively relevant character from the APPROVED Story Foundation and Original User Theory.

STRICT RULES:
1. NEVER extract organizations, teams, or factions (like "The X-Men" or "Oscorp") as a single character record — extract the named individuals and record their faction in "faction".
2. Keep distinct Alternate-Universe (AU) versions of a character separate ONLY when they are narratively distinct entities in separate universes (set "universe" clearly, e.g. "Universe X" vs "Universe Y", and link them in "relationships" as "alternate_universe").
3. Separate narrative info from physical/visual details cleanly.
4. For unknown visual or biographical details, write "Unspecified in canon" or concise plausible visual placeholders clearly marked — NEVER fabricate contradictory canon.
5. Output ONLY valid raw JSON matching this schema:

{
  "characters": [
    {
      "name": "string",
      "aliases": ["string"],
      "universe": "string",
      "faction": "string",
      "role": "main_hero|main_villain|supporting_hero|supporting_villain|neutral|background|custom",
      "bible": {
        "identity": {
          "name": "string",
          "alias": "string",
          "universe": "string",
          "faction": "string",
          "role": "main_hero",
          "approximateAge": "string",
          "biography": "string"
        },
        "personality": {
          "traits": ["string"],
          "goals": "string",
          "motivations": "string",
          "fears": "string",
          "strengths": "string",
          "weaknesses": "string",
          "emotionalBehavior": "string",
          "dialogueStyle": "string"
        },
        "visualIdentity": {
          "faceDescription": "string",
          "hairDetails": "string",
          "eyeDetails": "string",
          "skinTone": "string",
          "bodyProportions": "string",
          "heightBuild": "string",
          "distinguishingFeatures": "string",
          "costumeDescription": "string",
          "costumeMaterials": "string",
          "colorPalette": "string",
          "accessories": "string",
          "weaponsOrTools": "string",
          "artStyle": "string"
        },
        "storyInfo": {
          "powersAndAbilities": "string",
          "limitations": "string",
          "relationshipsSummary": "string",
          "personalConflicts": "string",
          "storyArc": "string",
          "universeDifferences": "string"
        }
      }
    }
  ],
  "relationships": [
    {
      "characterA": "string",
      "characterB": "string",
      "relationType": "ally|rival|enemy|mentor|family|betrayal|alternate_universe|neutral",
      "description": "string"
    }
  ]
}`;

export function composeLegacyDescriptionFromBible(bible: CharacterBible): string {
  const id = bible.identity;
  const vis = bible.visualIdentity;
  return [
    `${id.name}${id.alias ? ` (${id.alias})` : ""} — ${id.role.replace(/_/g, " ")} [${id.universe || "Primary Universe"}]`,
    vis.faceDescription ? `Face: ${vis.faceDescription}` : "",
    vis.hairDetails ? `Hair: ${vis.hairDetails}` : "",
    vis.eyeDetails ? `Eyes: ${vis.eyeDetails}` : "",
    vis.heightBuild ? `Build: ${vis.heightBuild}` : "",
    vis.costumeDescription ? `Costume: ${vis.costumeDescription}` : "",
    vis.colorPalette ? `Palette: ${vis.colorPalette}` : "",
    vis.artStyle ? `Style: ${vis.artStyle}` : "",
  ]
    .filter(Boolean)
    .join(". ");
}

function normalizeToken(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function parseAliases(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function extractCharactersFromApprovedStory(params: {
  ai: AIProvider;
  projectId: string;
}) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, params.projectId));

  if (!project) {
    throw new Error("Project not found");
  }
  if (!project.approvedStoryVersionId) {
    throw new Error("STORY_NOT_APPROVED");
  }

  const [approvedStory] = await db
    .select()
    .from(storyFoundations)
    .where(
      and(
        eq(storyFoundations.id, project.approvedStoryVersionId),
        eq(storyFoundations.projectId, params.projectId),
        eq(storyFoundations.status, "approved")
      )
    );

  if (!approvedStory) {
    throw new Error("STORY_NOT_APPROVED");
  }

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, params.projectId));

  const userPrompt = [
    `Project Title: ${approvedStory.title || project.title}`,
    `Visual Style Preference: ${theory?.visualStyle || "american_comic"}`,
    theory?.rawTheory ? `Original User Theory:\n${theory.rawTheory}` : "",
    `\nAPPROVED STORY FOUNDATION (v${approvedStory.versionNum}):`,
    `Logline: ${approvedStory.logline}`,
    `Premise: ${approvedStory.premise}`,
    `Synopsis:\n${approvedStory.synopsis}`,
    `Story World:\n${approvedStory.storyWorld}`,
    `Central Conflict:\n${approvedStory.centralConflict}`,
    `Character Motivations:\n${JSON.stringify(approvedStory.characterMotivations || [])}`,
    `Visual Direction:\n${JSON.stringify(approvedStory.visualDirection || {})}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  let json: {
    characters?: Array<Record<string, unknown>>;
    relationships?: Array<Record<string, unknown>>;
  } = {};
  let extractErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawText = await params.ai.generateText(
        attempt === 0
          ? userPrompt
          : `${userPrompt}\n\nIMPORTANT: Return COMPLETE valid JSON with top-level keys "characters" and "relationships". Do not truncate.`,
        {
          systemPrompt: THEORY_CHARACTER_EXTRACT_PROMPT,
          temperature: attempt === 0 ? 0.35 : 0.2,
          maxTokens: 8192,
          responseFormat: "json",
        }
      );
      json = extractJsonPayload<{
        characters?: Array<Record<string, unknown>>;
        relationships?: Array<Record<string, unknown>>;
      }>(rawText);
      break;
    } catch (err) {
      extractErr = err;
    }
  }
  if (!json || (!Array.isArray(json) && !Array.isArray(json.characters))) {
    if (extractErr) throw extractErr;
  }

  const rawChars = Array.isArray(json)
    ? json
    : Array.isArray(json?.characters)
      ? json.characters
      : [];
  const rawRelations =
    !Array.isArray(json) && Array.isArray(json?.relationships)
      ? json.relationships
      : [];

  if (rawChars.length === 0) {
    throw new Error("AI did not return any valid characters");
  }

  const existingChars = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, params.projectId));

  const created: Array<typeof characters.$inferSelect> = [];
  const skippedDuplicates: Array<{ name: string; existingId: string }> = [];
  const reconciliationCandidates: ReconciliationCandidate[] = [];
  const nameToId = new Map<string, string>();
  for (const ex of existingChars) {
    nameToId.set(normalizeToken(ex.name), ex.id);
    for (const al of parseAliases(ex.aliases)) {
      nameToId.set(`${normalizeToken(al)}::${normalizeToken(ex.universeName)}`, ex.id);
    }
  }

  for (const item of rawChars) {
    const rawName = String(item.name || "").trim();
    if (!rawName) continue;
    const role: CharacterRole = normalizeRole(
      item.role || (item.bible as Record<string, Record<string, unknown>>)?.identity?.role
    );
    const universe = String(
      item.universe ||
        (item.bible as Record<string, Record<string, unknown>>)?.identity?.universe ||
        ""
    ).trim();
    const faction = String(
      item.faction ||
        (item.bible as Record<string, Record<string, unknown>>)?.identity?.faction ||
        ""
    ).trim();
    const aliases = Array.isArray(item.aliases)
      ? item.aliases.map((a: unknown) => String(a).trim()).filter(Boolean)
      : [];

    const bibleInput =
      item.bible && typeof item.bible === "object"
        ? (item.bible as Partial<CharacterBible>)
        : {};
    const bible = buildDefaultCharacterBible({
      ...bibleInput,
      identity: {
        name: rawName,
        alias: bibleInput.identity?.alias || aliases[0] || "",
        universe: bibleInput.identity?.universe || universe,
        faction: bibleInput.identity?.faction || faction,
        role,
        customRole: bibleInput.identity?.customRole || "",
        approximateAge: bibleInput.identity?.approximateAge || "Unspecified",
        biography: bibleInput.identity?.biography || "",
      },
      visualIdentity: {
        faceDescription: bibleInput.visualIdentity?.faceDescription || "",
        hairDetails: bibleInput.visualIdentity?.hairDetails || "",
        eyeDetails: bibleInput.visualIdentity?.eyeDetails || "",
        skinTone: bibleInput.visualIdentity?.skinTone || "",
        bodyProportions: bibleInput.visualIdentity?.bodyProportions || "",
        heightBuild: bibleInput.visualIdentity?.heightBuild || "",
        distinguishingFeatures: bibleInput.visualIdentity?.distinguishingFeatures || "",
        costumeDescription: bibleInput.visualIdentity?.costumeDescription || "",
        costumeMaterials: bibleInput.visualIdentity?.costumeMaterials || "",
        colorPalette: bibleInput.visualIdentity?.colorPalette || "",
        accessories: bibleInput.visualIdentity?.accessories || "",
        weaponsOrTools: bibleInput.visualIdentity?.weaponsOrTools || "",
        artStyle:
          bibleInput.visualIdentity?.artStyle ||
          theory?.visualStyle?.replace(/_/g, " ") ||
          "american comic",
      },
    });

    // Compare against existing characters carefully (name + alias + universe)
    const normName = normalizeToken(rawName);
    const normUni = normalizeToken(universe);
    const allNewTokens = new Set([normName, ...aliases.map(normalizeToken)].filter(Boolean));

    const exactMatch = existingChars.find((ex) => {
      const exTokens = new Set(
        [normalizeToken(ex.name), ...parseAliases(ex.aliases).map(normalizeToken)].filter(Boolean)
      );
      const overlaps = [...allNewTokens].some((t) => exTokens.has(t));
      if (!overlaps) return false;
      const exUni = normalizeToken(ex.universeName);
      return !exUni || !normUni || exUni === normUni;
    });

    if (exactMatch) {
      // Exact or compatible match -> preserve existing approved references cleanly; mark reconciled to current story
      skippedDuplicates.push({ name: rawName, existingId: exactMatch.id });
      nameToId.set(normName, exactMatch.id);
      if (exactMatch.isStale === 1) {
        await db
          .update(characters)
          .set({ isStale: 0, sourceStoryVersionId: approvedStory.id })
          .where(eq(characters.id, exactMatch.id));
      }
      continue;
    }

    // Check ambiguous match: shared alias/name across different universes OR shared first name
    const firstToken = normName.split(" ")[0];
    const uncertainMatch = existingChars.find((ex) => {
      const exTokens = new Set(
        [normalizeToken(ex.name), ...parseAliases(ex.aliases).map(normalizeToken)].filter(Boolean)
      );
      const tokenOverlap = [...allNewTokens].some((t) => exTokens.has(t));
      const exUni = normalizeToken(ex.universeName);
      if (tokenOverlap && exUni && normUni && exUni !== normUni) {
        return true;
      }
      const exFirst = normalizeToken(ex.name).split(" ")[0];
      return firstToken.length >= 4 && firstToken === exFirst;
    });

    if (uncertainMatch) {
      const exUni = normalizeToken(uncertainMatch.universeName);
      reconciliationCandidates.push({
        extractedName: rawName,
        extractedUniverse: universe,
        extractedRole: role,
        existingCharacterId: uncertainMatch.id,
        existingCharacterName: uncertainMatch.name,
        existingUniverse: uncertainMatch.universeName || "",
        reason:
          exUni && normUni && exUni !== normUni
            ? `Shared name/alias across universes (${uncertainMatch.universeName || "?"} vs ${universe || "?"})`
            : `Similar name (${uncertainMatch.name} vs ${rawName}) — confirm merge or keep distinct`,
        candidatePayload: {
          name: rawName,
          aliases,
          universe,
          faction,
          role,
          bible,
          sourceStoryVersionId: approvedStory.id,
        },
      });
      continue;
    }

    const newId = genId();
    const [inserted] = await db
      .insert(characters)
      .values({
        id: newId,
        projectId: params.projectId,
        name: rawName,
        description: composeLegacyDescriptionFromBible(bible),
        visualHint: `${bible.visualIdentity.costumeDescription} ${bible.visualIdentity.colorPalette}`.trim(),
        scope: role === "main_hero" || role === "main_villain" ? "main" : "main",
        role,
        universeName: universe,
        faction,
        aliases: JSON.stringify(aliases),
        bibleJson: JSON.stringify(bible),
        bibleVersion: 1,
        visualProfileJson: JSON.stringify(bible.visualIdentity),
        approvalStatus: "draft",
        sourceStoryVersionId: approvedStory.id,
        isStale: 0,
      })
      .returning();

    created.push(inserted);
    existingChars.push(inserted);
    nameToId.set(normName, newId);
  }

  // Insert extracted relationships cleanly without duplicating pairs
  const existingRels = await db
    .select()
    .from(characterRelations)
    .where(eq(characterRelations.projectId, params.projectId));

  for (const rel of rawRelations) {
    const aName = normalizeToken(String(rel.characterA || ""));
    const bName = normalizeToken(String(rel.characterB || ""));
    const idA = nameToId.get(aName);
    const idB = nameToId.get(bName);
    if (!idA || !idB || idA === idB) continue;
    const exists = existingRels.some(
      (r) =>
        (r.characterAId === idA && r.characterBId === idB) ||
        (r.characterAId === idB && r.characterBId === idA)
    );
    if (exists) continue;
    const [insertedRel] = await db
      .insert(characterRelations)
      .values({
        id: genId(),
        projectId: params.projectId,
        characterAId: idA,
        characterBId: idB,
        relationType: String(rel.relationType || "neutral"),
        description: String(rel.description || ""),
      })
      .returning();
    existingRels.push(insertedRel);
  }

  return {
    created,
    skippedDuplicates,
    reconciliationCandidates,
    approvedStoryVersionId: approvedStory.id,
  };
}

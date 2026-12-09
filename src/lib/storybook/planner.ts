import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  projects,
  storyFoundations,
  storybookBlocks,
  storybookChapters,
  storybookDocuments,
  theoryInputs,
  worldBibles,
} from "@/lib/db/schema";
import type { AIProvider } from "@/lib/ai/types";
import { extractJsonPayload } from "@/lib/theory/validators";
import { buildLanguagePromptDirective, normalizeLanguage } from "@/lib/language";
import { id as genId } from "@/lib/id";
import type {
  StorybookBlockType,
  StorybookDialogueLine,
  StorybookPanelSlot,
} from "./types";

const ALLOWED_BLOCK_TYPES = new Set<StorybookBlockType>([
  "hero_illustration",
  "narration",
  "character_intro",
  "full_illustration",
  "panel_sequence_2",
  "panel_sequence_3",
  "action_panel",
  "dialogue_sequence",
  "dramatic_reveal",
  "closing_illustration",
]);

const EDITORIAL_STORYBOOK_PROMPT = `You are a Principal Illustrated Comic-Storybook Showrunner, Editorial Layout Director, and Visual Storyteller.
Transform an approved comic Story Foundation, Character Roster, and World Bibles into an **Editorial Illustrated Comic Book** — combining rich prose narration with varied, narrative-driven illustrations and multi-panel comic sequences (similar to a premium published graphic-novel feature).

DESIGN & COMPOSITION RULES:
1. Never output plain walls of text or repetitive identical blocks. Interleave strong uppercase CHAPTER HEADINGS, balanced NARRATION paragraphs, large HERO/CHARACTER/DRAMATIC artwork blocks, small italic CAPTIONS, and sequential 2-panel or 3-panel COMIC SEQUENCES ("panel_sequence_2", "panel_sequence_3") with crisp speech/caption lines.
2. Every visual prompt MUST describe pure artwork ONLY — NEVER put speech bubbles, titles, watermarks, or embedded dialogue text inside visualPrompt or panel prompts!
3. Put spoken dialogue and caption lines in "dialogueLines" / "panels[].dialogueLines" so the HTML/CSS typography engine renders them cleanly over/beside panels.
4. Reference characters using exact character names and keep universes visually consistent via worldName.
5. Output ONLY valid JSON:
{
  "title": "Comic Book Title",
  "subtitle": "Short atmospheric subtitle",
  "coverPrompt": "Dramatic cinematic cover art description with top negative space for masthead title (PURE ARTWORK NO TEXT)",
  "coverCaption": "Short editorial caption for cover",
  "chapters": [
    {
      "chapterOrder": 1,
      "heading": "BOLD UPPERCASE CHAPTER TITLE",
      "summary": "Brief chapter summary",
      "blocks": [
        {
          "blockType": "narration|hero_illustration|character_intro|full_illustration|panel_sequence_2|panel_sequence_3|action_panel|dialogue_sequence|dramatic_reveal|closing_illustration",
          "title": "Optional sub-heading or character spotlight name",
          "textContent": "Vivid editorial story paragraph providing narrative context before/after visuals",
          "caption": "Concise italic caption describing the illustration scene or issue feel",
          "characterNames": ["Exact Name"],
          "worldName": "Matching Universe Name",
          "visualPrompt": "Rich cinematic illustration prompt for 1-image blocks (empty for narration-only blocks)",
          "cameraAngle": "low angle hero shot|wide establishing|dramatic close-up|dynamic diagonal",
          "mood": "foreboding|heroic|urgent|emotional|explosive",
          "panels": [
            {
              "panelOrder": 1,
              "prompt": "Pure artwork prompt for panel 1 in a 2-panel or 3-panel sequence",
              "caption": "Short panel beat",
              "cameraAngle": "wide|medium|close_up",
              "characterNames": ["Exact Name"],
              "dialogueLines": [
                { "speaker": "Character", "text": "Concise punchy comic dialogue", "type": "speech" }
              ]
            }
          ],
          "dialogueLines": [
            { "speaker": "Character", "text": "Dialogue or narration caption", "type": "speech|thought|caption" }
          ]
        }
      ]
    }
  ]
}`;

export async function generateEditorialStorybookPlan(params: {
  ai: AIProvider;
  projectId: string;
  storyVersionId?: string;
  language?: string;
  visualStyle?: string;
}) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, params.projectId));
  if (!project) throw new Error("Project not found");

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, params.projectId));

  const storyRows = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.projectId, params.projectId))
    .orderBy(desc(storyFoundations.versionNum));

  const story =
    (params.storyVersionId
      ? storyRows.find((s) => s.id === params.storyVersionId)
      : undefined) ??
    storyRows.find((s) => s.status === "approved") ??
    storyRows[0];

  if (!story) {
    throw new Error("Generate and approve a Story Foundation before creating the Visual Storybook.");
  }

  const projectChars = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, params.projectId));

  const worlds = await db
    .select()
    .from(worldBibles)
    .where(eq(worldBibles.projectId, params.projectId));

  const lang = normalizeLanguage(params.language || project.language || theory?.language);
  const visualStyle = params.visualStyle || theory?.visualStyle || "modern_comic";
  const lengthTarget =
    theory?.storyLength === "epic_arc"
      ? "4 to 5 chapters (approx. 5-6 varied blocks per chapter)"
      : theory?.storyLength === "short_issue"
        ? "3 chapters (approx. 4 varied blocks per chapter including hero_illustration, panel_sequence_2/3, narration, and dramatic_reveal)"
        : "3 to 4 chapters (approx. 4-5 varied blocks per chapter including hero_illustration, character_intro, panel_sequence_2, panel_sequence_3, narration, and dramatic_reveal)";

  const userPrompt = [
    buildLanguagePromptDirective(lang),
    `Target Scope: ${lengthTarget}`,
    `Visual Art Style: ${visualStyle}`,
    `Approved Story Title: ${story.title}\nLogline: ${story.logline}\nSynopsis:\n${story.synopsis}`,
    `Central Conflict: ${story.centralConflict}`,
    `Story Structure: ${JSON.stringify(story.storyStructure || {})}`,
    `Plot Beats: ${JSON.stringify(story.plotBeats || [])}`,
    `Visual Direction: ${JSON.stringify(story.visualDirection || {})}`,
    `Characters (${projectChars.length}):\n${projectChars
      .map(
        (c) =>
          `- ${c.name} [${c.role || "character"}] (${c.universeName || "Primary"}): ${c.visualHint || c.description || ""}`
      )
      .join("\n")}`,
    worlds.length > 0
      ? `World Bibles (${worlds.length}):\n${worlds
          .map(
            (w) =>
              `- ${w.universeName}: ${w.architecturalStyle}; Lighting: ${w.lighting}; Colors: ${w.dominantColors}; Hazards: ${w.hazards}`
          )
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  let parsed: {
    title?: string;
    subtitle?: string;
    coverPrompt?: string;
    coverCaption?: string;
    chapters?: Array<Record<string, unknown>>;
  } = {};
  let planErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await params.ai.generateText(
        attempt === 0 ? userPrompt : `${userPrompt}\n\nIMPORTANT: Return COMPLETE non-truncated JSON with all chapters closed properly.`,
        {
          systemPrompt: EDITORIAL_STORYBOOK_PROMPT,
          temperature: attempt === 0 ? 0.5 : 0.3,
          maxTokens: 8192,
          responseFormat: "json",
        }
      );
      parsed = extractJsonPayload(raw);
      if (Array.isArray(parsed?.chapters) && parsed.chapters.length > 0) break;
    } catch (err) {
      planErr = err;
    }
  }

  const rawChapters = Array.isArray(parsed?.chapters) ? parsed.chapters : [];
  if (rawChapters.length === 0) {
    throw planErr instanceof Error ? planErr : new Error("Editorial Storybook planner returned zero chapters");
  }

  const charByName = new Map(projectChars.map((c) => [c.name.trim().toLowerCase(), c.id]));
  const worldByName = new Map(worlds.map((w) => [w.universeName.trim().toLowerCase(), w.id]));

  const resolveCharIds = (names: unknown): string[] => {
    if (!Array.isArray(names)) return [];
    const out: string[] = [];
    for (const rawName of names) {
      const n = String(rawName || "").trim().toLowerCase();
      if (!n) continue;
      if (charByName.has(n)) {
        out.push(charByName.get(n)!);
      } else {
        for (const [k, v] of charByName.entries()) {
          if (k.includes(n) || n.includes(k)) {
            out.push(v);
            break;
          }
        }
      }
    }
    return [...new Set(out)];
  };

  const resolveWorldId = (name: unknown): string | null => {
    const n = String(name || "").trim().toLowerCase();
    if (!n) return worlds[0]?.id ?? null;
    if (worldByName.has(n)) return worldByName.get(n)!;
    for (const [k, v] of worldByName.entries()) {
      if (k.includes(n) || n.includes(k)) return v;
    }
    return worlds[0]?.id ?? null;
  };

  const normalizeDialogues = (items: unknown): StorybookDialogueLine[] => {
    if (!Array.isArray(items)) return [];
    return items
      .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === "object"))
      .map((d) => ({
        speaker: String(d.speaker || "").trim(),
        text: String(d.text || d.content || "").trim(),
        type: (d.type === "thought" || d.type === "caption" ? d.type : "speech") as
          | "speech"
          | "thought"
          | "caption",
      }))
      .filter((d) => d.text.length > 0);
  };

  const now = new Date();
  const bookId = genId();
  const bookTitle = String(parsed.title || story.title || project.title).trim();

  db.transaction((tx) => {
    // Every plan is a new versioned document. Previous successful books and exports
    // remain addressable and are never destroyed by regeneration.
    tx.insert(storybookDocuments)
      .values({
        id: bookId,
        projectId: params.projectId,
        storyVersionId: story.id,
        title: bookTitle,
        subtitle: String(parsed.subtitle || story.logline || "").slice(0, 180),
        language: lang,
        visualStyle,
        status: "draft",
        coverImageUrl: null,
        coverCaption: String(parsed.coverCaption || parsed.coverPrompt || `${bookTitle} — Official Illustrated Edition`).slice(0, 220),
        creditsText: `Story & Art Direction generated in ZAM AI Comic Builder Pro (${lang.toUpperCase()})`,
        qcReportJson: {},
        latestPdfUrl: null,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    rawChapters.slice(0, 8).forEach((ch, chIdx) => {
      const chapterId = genId();
      const chOrder = idxOrOrder(ch.chapterOrder, chIdx + 1);
      tx.insert(storybookChapters)
        .values({
          id: chapterId,
          bookId,
          projectId: params.projectId,
          chapterOrder: chOrder,
          heading: String(ch.heading || `CHAPTER ${chOrder}`).toUpperCase(),
          summary: String(ch.summary || ""),
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const rawBlocks = Array.isArray(ch.blocks) ? ch.blocks : [];
      rawBlocks.forEach((b, bIdx) => {
        const rawObj = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
        const rawType = String(rawObj.blockType || "narration");
        const blockType: StorybookBlockType = ALLOWED_BLOCK_TYPES.has(
          rawType as StorybookBlockType
        )
          ? (rawType as StorybookBlockType)
          : "narration";

        const charIds = resolveCharIds(rawObj.characterNames);
        const worldId = resolveWorldId(rawObj.worldName);
        const rawPanels = Array.isArray(rawObj.panels) ? rawObj.panels : [];

        const panelCount =
          blockType === "panel_sequence_3"
            ? 3
            : blockType === "panel_sequence_2"
              ? 2
              : Math.max(1, rawPanels.length || 1);

        const panelsJson: StorybookPanelSlot[] =
          blockType === "panel_sequence_2" || blockType === "panel_sequence_3"
            ? Array.from({ length: panelCount }, (_, pIdx) => {
                const rp = (rawPanels[pIdx] || {}) as Record<string, unknown>;
                return {
                  panelOrder: pIdx + 1,
                  prompt: String(
                    rp.prompt ||
                      `${rawObj.visualPrompt || rawObj.textContent || "Dramatic comic panel moment"} (Panel ${pIdx + 1} of ${panelCount})`
                  ),
                  caption: String(rp.caption || ""),
                  cameraAngle: String(rp.cameraAngle || (pIdx === 0 ? "wide" : "medium")),
                  characterIds: resolveCharIds(rp.characterNames || rawObj.characterNames),
                  dialogueLines: normalizeDialogues(rp.dialogueLines),
                  imageUrl: null,
                  versions: [],
                };
              })
            : [];

        const needsSingleArt =
          blockType !== "narration" &&
          blockType !== "panel_sequence_2" &&
          blockType !== "panel_sequence_3" &&
          blockType !== "dialogue_sequence";

        const visualPrompt = String(
          rawObj.visualPrompt ||
            (needsSingleArt ? rawObj.caption || rawObj.textContent || rawObj.title || "" : "")
        ).trim();

        tx.insert(storybookBlocks)
          .values({
            id: genId(),
            chapterId,
            bookId,
            projectId: params.projectId,
            blockOrder: bIdx + 1,
            blockType,
            title: String(rawObj.title || ""),
            textContent: String(rawObj.textContent || ""),
            caption: String(rawObj.caption || ""),
            dialogueJson: normalizeDialogues(rawObj.dialogueLines),
            characterIds: charIds,
            worldId,
            visualPrompt,
            cameraAngle: String(rawObj.cameraAngle || "cinematic medium"),
            mood: String(rawObj.mood || "dramatic"),
            panelCount,
            panelsJson,
            imageUrl: null,
            versionsJson: [],
            qualityStatus: "unchecked",
            qualityNotes: [],
            status: needsSingleArt || panelsJson.length > 0 ? "planned" : "ready",
            createdAt: now,
            updatedAt: now,
          })
          .run();
      });
    });
  });

  return bookId;
}

function idxOrOrder(val: unknown, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? Math.round(val) : fallback;
}

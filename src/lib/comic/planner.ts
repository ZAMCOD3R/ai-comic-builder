import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  comicIssues,
  comicPages,
  comicPanels,
  comicTextObjects,
} from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import type { AIProvider } from "@/lib/ai/types";
import { extractJsonPayload } from "@/lib/theory/validators";
import {
  COMIC_LAYOUT_TEMPLATES,
  getLayoutTemplate,
  resolvePagePanelRects,
} from "./layouts";
import type { ComicLayoutId, ComicTailDirection, ComicTextType } from "./types";

const VALID_LAYOUTS = new Set<string>(COMIC_LAYOUT_TEMPLATES.map((l) => l.id));
const VALID_PACING = new Set([
  "slow_emotional",
  "balanced",
  "fast_action",
  "splash",
  "spread",
]);

export const COMIC_PAGE_PLANNER_PROMPT = `You are a Principal Comic Book Art Director and Sequential Narrative Planner.
Convert the approved comic Story Foundation and approved Characters into a cohesive, page-by-page Comic Issue Plan.

CRITICAL RULES:
1. Vary pacing and page layouts naturally (do NOT repeat an identical 6-panel grid on every page!). Use splash/hero layouts for key reveals and emotional turning points, and dynamic 4-6 panel grids for action sequences.
2. Each page must serve a distinct sequential storytelling purpose (e.g., Establishing Scene, Character Intro, Conflict Escalation, Emotional Conversation, Battle Choreography, Plot Revelation, Cliffhanger).
3. Maintain continuity across consecutive pages and universes.
4. Allowed layoutId values: splash_1, two_horizontal, three_horizontal, vertical_strips_3, hero_left_3, grid_4, cinematic_top_4, action_asymmetric_4, grid_6, spread_6.
5. Output ONLY valid JSON matching this schema:

{
  "pages": [
    {
      "pageNumber": 1,
      "title": "short page title",
      "purpose": "establishing_scene|character_intro|conflict_escalation|emotional_dialogue|battle_sequence|revelation|cliffhanger",
      "beatSummary": "detailed narrative beat describing what unfolds visually and emotionally on this page",
      "pacing": "slow_emotional|balanced|fast_action|splash|spread",
      "layoutId": "cinematic_top_4",
      "pageType": "story|splash|spread"
    }
  ]
}`;

export const COMIC_PANEL_BREAKDOWN_PROMPT = `You are a Master Comic Cinematographer, Penciler & Letterer.
Break one approved Comic Page Beat into sequential comic panels matching the exact target panel count of the page's layout.

CRITICAL RULES:
1. Generate artwork instructions for PURE VISUAL STORYTELLING — do NOT include speech bubbles or dialogue text inside the artwork prompt!
2. Put all spoken dialogue, thought bubbles, narration captions, and sound effects into each panel's "textItems" array instead.
3. Reference characters by their EXACT names from the Approved Characters list provided.
4. Track continuity cleanly (character facing direction, costumes, lighting, time of day, held objects, injuries).
5. Allowed cameraFraming: extreme_wide, wide, medium, close_up, extreme_close_up, over_shoulder, pov, dutch_angle, dynamic_action.
6. Allowed cameraAngle: eye_level, low_angle, high_angle, bird_eye, worm_eye.
7. Output ONLY valid JSON:

{
  "panels": [
    {
      "panelOrder": 1,
      "description": "what is depicted in this panel",
      "visualObjective": "narrative purpose of the shot",
      "cameraFraming": "wide",
      "cameraAngle": "low_angle",
      "characters": ["Exact Character Name"],
      "environment": "location, weather, sky, props",
      "actions": "character body language & motion",
      "expressions": "facial expression",
      "lighting": "lighting direction & color temperature",
      "compositionNotes": "foreground/midground/background & negative space for dialogue",
      "continuityNotes": "facing left/right, costume, props held, sky state",
      "preferredSize": "wide|large|medium|small|tall|splash",
      "textItems": [
        {
          "type": "speech_bubble|thought_bubble|narration_box|caption_box|sfx|whisper_bubble|shout_bubble",
          "speaker": "Exact Character Name or Narrator",
          "content": "Concise punchy comic line",
          "tailDirection": "bottom_left|bottom_right|top_left|top_right|none"
        }
      ]
    }
  ]
}`;

export async function generateComicPagePlan(params: {
  ai: AIProvider;
  issue: typeof comicIssues.$inferSelect;
  targetPageCount?: number;
  planNotes?: string;
  story: {
    title: string;
    logline: string;
    synopsis: string;
    storyWorld: string;
    centralConflict: string;
    plotBeats: unknown;
    visualDirection: unknown;
  };
  characters: Array<{
    id: string;
    name: string;
    universeName: string | null;
    role: string | null;
    description: string | null;
  }>;
}) {
  const { ai, issue, story, characters } = params;
  const effectivePages = Math.max(1, params.targetPageCount || issue.targetPageCount || 4);
  const userPrompt = [
    `Comic Issue: ${issue.title} (#${issue.issueNumber})`,
    `Target Page Count: ${effectivePages}`,
    params.planNotes ? `Director Pacing Notes:\n${params.planNotes}` : "",
    `Visual Style: ${issue.visualStyle} | Reading Direction: ${issue.readingDirection.toUpperCase()}`,
    `\nApproved Story Title: ${story.title}`,
    `Logline: ${story.logline}`,
    `Synopsis:\n${story.synopsis}`,
    `Story World:\n${story.storyWorld}`,
    `Central Conflict:\n${story.centralConflict}`,
    `Plot Beats:\n${JSON.stringify(story.plotBeats || [])}`,
    `Visual Direction:\n${JSON.stringify(story.visualDirection || {})}`,
    `\nApproved Characters (${characters.length}):`,
    characters
      .map(
        (c) =>
          `- ${c.name} [${c.role || "hero"}] (Universe: ${c.universeName || "Primary"}) — ${c.description || ""}`
      )
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await ai.generateText(userPrompt, {
    systemPrompt: COMIC_PAGE_PLANNER_PROMPT,
    temperature: 0.4,
  });

  const parsed = extractJsonPayload<{
    pages?: Array<Record<string, unknown>>;
  }>(raw);
  const rawPages = Array.isArray(parsed?.pages)
    ? parsed.pages
    : Array.isArray(parsed)
      ? (parsed as Array<Record<string, unknown>>)
      : [];

  if (rawPages.length === 0) {
    throw new Error("AI page planner returned zero pages");
  }

  const normalizedPages = rawPages
    .slice(0, effectivePages)
    .map((p, idx) => {
      const layoutRaw = String(p.layoutId || "grid_4");
      const layoutId: ComicLayoutId = VALID_LAYOUTS.has(layoutRaw)
        ? (layoutRaw as ComicLayoutId)
        : idx === 0
          ? "cinematic_top_4"
          : "grid_4";
      const pacingRaw = String(p.pacing || "balanced");
      const pacing = VALID_PACING.has(pacingRaw)
        ? (pacingRaw as "slow_emotional" | "balanced" | "fast_action" | "splash" | "spread")
        : "balanced";
      const pageType =
        layoutId === "splash_1"
          ? "splash"
          : layoutId === "spread_6"
            ? "spread"
            : "story";

      return {
        id: genId(),
        issueId: issue.id,
        projectId: issue.projectId,
        pageNumber: idx + 1,
        pageType: pageType as "story" | "splash" | "spread" | "credits",
        title: String(p.title || `Page ${idx + 1}`).trim(),
        purpose: String(p.purpose || "narrative_progression").trim(),
        beatSummary: String(p.beatSummary || "").trim(),
        pacing,
        layoutId,
        gutterPx: 16,
        borderPx: 3,
        backgroundColor: "#ffffff",
        status: "planned" as const,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

  db.transaction((tx) => {
    tx.delete(comicPages).where(eq(comicPages.issueId, issue.id)).run();
    for (const pg of normalizedPages) {
      tx.insert(comicPages).values(pg).run();
    }
    tx.update(comicIssues)
      .set({
        status: "planned",
        targetPageCount: normalizedPages.length,
        updatedAt: new Date(),
      })
      .where(eq(comicIssues.id, issue.id))
      .run();
  });

  return normalizedPages;
}

export function buildDeterministicPanelPrompt(params: {
  panel: {
    description: string;
    visualObjective: string;
    cameraFraming: string;
    cameraAngle: string;
    environmentDesc: string;
    actions: string;
    expressions: string;
    lighting: string;
    compositionNotes: string;
    continuityNotes: string;
  };
  visualStyle: string;
  characterDescriptions: string[];
}): string {
  const { panel, visualStyle, characterDescriptions } = params;
  return [
    `COMIC PANEL ARTWORK — PURE ILLUSTRATION ONLY (NO TEXT, NO SPEECH BUBBLES, NO CAPTIONS, NO WATERMARKS).`,
    `Art Style: ${visualStyle.replace(/_/g, " ")}. Clean crisp comic ink & color rendering.`,
    `Camera: ${panel.cameraFraming.replace(/_/g, " ")}, ${panel.cameraAngle.replace(/_/g, " ")} angle.`,
    `Scene Description: ${panel.description}`,
    panel.visualObjective ? `Visual Focus: ${panel.visualObjective}` : "",
    characterDescriptions.length > 0
      ? `Characters Present:\n${characterDescriptions.join("\n")}`
      : "No characters in frame (environment/object shot).",
    panel.actions ? `Action / Pose: ${panel.actions}` : "",
    panel.expressions ? `Facial Expressions: ${panel.expressions}` : "",
    panel.environmentDesc ? `Environment: ${panel.environmentDesc}` : "",
    panel.lighting ? `Lighting & Mood: ${panel.lighting}` : "",
    panel.compositionNotes
      ? `Composition & Negative Space (leave headroom cleanly for lettering): ${panel.compositionNotes}`
      : "Leave balanced negative space in upper quadrant for comic speech bubbles.",
    panel.continuityNotes ? `Continuity Lock: ${panel.continuityNotes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function resolveCharacterIdsByNames(
  names: unknown,
  allChars: Array<{ id: string; name: string; aliases: string | null }>
): string[] {
  if (!Array.isArray(names)) return [];
  const ids: string[] = [];
  for (const raw of names) {
    const q = String(raw || "").trim().toLowerCase();
    if (!q) continue;
    const match = allChars.find((c) => {
      if (c.name.toLowerCase().trim() === q) return true;
      try {
        const al = JSON.parse(c.aliases || "[]") as string[];
        return al.some((a) => a.toLowerCase().trim() === q);
      } catch {
        return false;
      }
    });
    if (match && !ids.includes(match.id)) {
      ids.push(match.id);
    }
  }
  return ids;
}

export async function breakdownComicPageWithAI(params: {
  ai: AIProvider;
  issue: typeof comicIssues.$inferSelect;
  page: typeof comicPages.$inferSelect;
  characters: Array<{
    id: string;
    name: string;
    aliases: string | null;
    universeName: string | null;
    visualHint: string | null;
    description: string | null;
  }>;
  previousPanelSummary?: string;
}) {
  const { ai, issue, page, characters, previousPanelSummary } = params;
  const tmpl = getLayoutTemplate(page.layoutId);
  const targetCount = tmpl.panelCount;

  const userPrompt = [
    `Comic Issue: ${issue.title} (#${issue.issueNumber}) | Style: ${issue.visualStyle}`,
    `Page ${page.pageNumber}: ${page.title} | Layout: ${tmpl.label} (Generate EXACTLY ${targetCount} panels)`,
    `Page Purpose: ${page.purpose}`,
    `Page Beat Summary:\n${page.beatSummary}`,
    previousPanelSummary
      ? `Previous Page Closing Continuity:\n${previousPanelSummary}`
      : "",
    `\nApproved Characters Available:`,
    characters
      .map(
        (c) =>
          `- ${c.name} (ID: ${c.id}, Universe: ${c.universeName || "Primary"}): ${c.visualHint || c.description || ""}`
      )
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await ai.generateText(userPrompt, {
    systemPrompt: COMIC_PANEL_BREAKDOWN_PROMPT,
    temperature: 0.4,
  });

  const parsed = extractJsonPayload<{
    panels?: Array<Record<string, unknown>>;
  }>(raw);
  const rawPanels = Array.isArray(parsed?.panels)
    ? parsed.panels
    : Array.isArray(parsed)
      ? (parsed as Array<Record<string, unknown>>)
      : [];

  if (rawPanels.length === 0) {
    throw new Error("AI panel breakdown returned zero panels");
  }

  const pageW = issue.pageWidth || 1200;
  const pageH = issue.pageHeight || 1800;
  const rects = resolvePagePanelRects({
    layoutId: page.layoutId,
    pageWidth: pageW,
    pageHeight: pageH,
    gutterPx: page.gutterPx,
    readingDirection: issue.readingDirection,
    panelCountOverride: targetCount,
  });

  const now = new Date();
  const insertedPanels: Array<typeof comicPanels.$inferSelect> = [];
  const insertedTextObjs: Array<typeof comicTextObjects.$inferSelect> = [];
  let globalReadingOrder = 1;

  for (let idx = 0; idx < Math.min(rawPanels.length, rects.length); idx++) {
    const rp = rawPanels[idx];
    const order = idx + 1;
    const panelId = genId();
    const charIds = resolveCharacterIdsByNames(rp.characters, characters);
    const charDescs = charIds
      .map((cid) => characters.find((c) => c.id === cid))
      .filter(Boolean)
      .map((c) => `- ${c!.name} (${c!.universeName || "Primary"}): ${c!.visualHint || c!.description || ""}`);

    const fields = {
      description: String(rp.description || "").trim(),
      visualObjective: String(rp.visualObjective || "").trim(),
      cameraFraming: String(rp.cameraFraming || "medium").trim(),
      cameraAngle: String(rp.cameraAngle || "eye_level").trim(),
      environmentDesc: String(rp.environment || "").trim(),
      actions: String(rp.actions || "").trim(),
      expressions: String(rp.expressions || "").trim(),
      lighting: String(rp.lighting || "").trim(),
      compositionNotes: String(rp.compositionNotes || "").trim(),
      continuityNotes: String(rp.continuityNotes || "").trim(),
    };

    const prompt = buildDeterministicPanelPrompt({
      panel: fields,
      visualStyle: issue.visualStyle,
      characterDescriptions: charDescs,
    });

    insertedPanels.push({
      id: panelId,
      pageId: page.id,
      issueId: issue.id,
      projectId: issue.projectId,
      panelOrder: order,
      sceneId: null,
      ...fields,
      characterIds: charIds,
      costumeOverridesJson: "{}",
      preferredSize: String(rp.preferredSize || "medium"),
      prompt,
      activeAssetId: null,
      cropX: 0.5,
      cropY: 0.5,
      cropScale: 1,
      qualityStatus: "unchecked",
      qualityNotes: "[]",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    const rect = rects[idx];
    const rawTexts = Array.isArray(rp.textItems) ? rp.textItems : [];
    rawTexts.slice(0, 3).forEach((tItem: Record<string, unknown>, tIdx: number) => {
      const tType = String(tItem.type || "speech_bubble");
      const validType: ComicTextType = [
        "speech_bubble",
        "thought_bubble",
        "narration_box",
        "caption_box",
        "sfx",
        "whisper_bubble",
        "shout_bubble",
      ].includes(tType)
        ? (tType as ComicTextType)
        : "speech_bubble";
      const speakerName = String(tItem.speaker || "").trim();
      const speakerMatch = characters.find(
        (c) => c.name.toLowerCase() === speakerName.toLowerCase()
      );
      const boxW = Math.min(0.42, (rect.w * 0.62) / pageW);
      const boxH = Math.min(0.14, (rect.h * 0.25) / pageH);
      const normX = Math.max(
        0.02,
        Math.min(0.95 - boxW, (rect.x + 14 + tIdx * 18) / pageW)
      );
      const normY = Math.max(
        0.02,
        Math.min(0.92 - boxH, (rect.y + 12 + tIdx * (boxH * pageH + 10)) / pageH)
      );
      const tailRaw = String(tItem.tailDirection || "bottom_left");
      const validTail: ComicTailDirection = [
        "bottom_left",
        "bottom_right",
        "top_left",
        "top_right",
        "left",
        "right",
        "none",
      ].includes(tailRaw)
        ? (tailRaw as ComicTailDirection)
        : "bottom_left";

      insertedTextObjs.push({
        id: genId(),
        panelId,
        pageId: page.id,
        issueId: issue.id,
        projectId: issue.projectId,
        type: validType,
        speakerCharacterId: speakerMatch?.id || null,
        speakerName,
        content: String(tItem.content || "").trim(),
        x: Number(normX.toFixed(4)),
        y: Number(normY.toFixed(4)),
        width: Number(boxW.toFixed(4)),
        height: Number(boxH.toFixed(4)),
        fontFamily: validType === "sfx" ? "impact" : "comic_sans",
        fontSize: validType === "narration_box" ? 20 : 22,
        textAlign: validType === "narration_box" ? "left" : "center",
        bgColor: validType === "narration_box" ? "#fef3c7" : "#ffffff",
        borderColor: "#111827",
        textColor: validType === "sfx" ? "#ef4444" : "#111827",
        tailDirection:
          validType === "narration_box" || validType === "caption_box" || validType === "sfx"
            ? "none"
            : validTail,
        tailTargetX: null,
        tailTargetY: null,
        layerOrder: tIdx + 1,
        readingOrder: globalReadingOrder++,
        createdAt: now,
        updatedAt: now,
      });
    });
  }

  db.transaction((tx) => {
    tx.delete(comicTextObjects).where(eq(comicTextObjects.pageId, page.id)).run();
    tx.delete(comicPanels).where(eq(comicPanels.pageId, page.id)).run();
    for (const p of insertedPanels) {
      tx.insert(comicPanels).values(p).run();
    }
    for (const t of insertedTextObjs) {
      if (t.content) tx.insert(comicTextObjects).values(t).run();
    }
    tx.update(comicPages)
      .set({ status: "broken_down", updatedAt: now })
      .where(eq(comicPages.id, page.id))
      .run();
  });

  const savedPanels = await db
    .select()
    .from(comicPanels)
    .where(and(eq(comicPanels.pageId, page.id), eq(comicPanels.issueId, issue.id)))
    .orderBy(asc(comicPanels.panelOrder));

  const savedTexts = await db
    .select()
    .from(comicTextObjects)
    .where(eq(comicTextObjects.pageId, page.id))
    .orderBy(asc(comicTextObjects.readingOrder));

  return { panels: savedPanels, textObjects: savedTexts };
}

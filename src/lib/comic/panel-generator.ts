import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characterAssets,
  characterCostumes,
  characters,
  comicCovers,
  comicIssues,
  comicPages,
  comicPanelAssets,
  comicPanels,
  comicTextObjects,
} from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import {
  resolveImageCapabilitiesMeta,
  resolveImageProvider,
  type ModelConfigPayload,
} from "@/lib/ai/provider-factory";
import { getImageModelCapabilities } from "@/lib/ai/model-limits";
import { detectTextCollisions, resolvePagePanelRects } from "./layouts";
import type { ComicCoverTypography, ComicTextObjectDTO } from "./types";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

function probeImageDimensions(absFilePath: string): { width: number; height: number } | null {
  try {
    const out = execFileSync("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height",
      "-of",
      "json",
      absFilePath,
    ]).toString();
    const json = JSON.parse(out) as { streams?: Array<{ width?: number; height?: number }> };
    const st = json.streams?.[0];
    if (st && st.width && st.height) {
      return { width: st.width, height: st.height };
    }
    return null;
  } catch {
    return null;
  }
}

export function evaluatePanelQuality(params: {
  panel: typeof comicPanels.$inferSelect;
  assetFileUrl: string | null;
  existingCharIds: Set<string>;
  panelRect?: { w: number; h: number };
  pageWidth: number;
  pageHeight: number;
  textObjects: ComicTextObjectDTO[];
}): { status: "passed" | "needs_review" | "failed"; notes: string[] } {
  const notes: string[] = [];
  if (!params.assetFileUrl) {
    return { status: "failed", notes: ["No active artwork file present for panel."] };
  }

  const abs = path.resolve(params.assetFileUrl);
  if (!fs.existsSync(abs)) {
    return { status: "failed", notes: [`Missing asset file on disk: ${params.assetFileUrl}`] };
  }
  const stat = fs.statSync(abs);
  if (stat.size < 100) {
    return { status: "failed", notes: ["Artwork file is empty or corrupt (<100 bytes)."] };
  }

  const dims = probeImageDimensions(abs);
  if (!dims) {
    return { status: "failed", notes: ["FFprobe could not decode valid raster dimensions."] };
  }

  if (params.panelRect) {
    const targetRatio = params.panelRect.w / Math.max(1, params.panelRect.h);
    const imgRatio = dims.width / Math.max(1, dims.height);
    const ratioDrift = Math.max(targetRatio / imgRatio, imgRatio / targetRatio);
    if (ratioDrift > 2.4 && dims.width > 100) {
      notes.push(
        `Aspect ratio differs strongly from slot (${dims.width}x${dims.height} vs ${params.panelRect.w}x${params.panelRect.h}); verify crop.`
      );
    }
  }

  const requiredCharIds = Array.isArray(params.panel.characterIds)
    ? (params.panel.characterIds as string[])
    : [];
  for (const cid of requiredCharIds) {
    if (!params.existingCharIds.has(cid)) {
      notes.push(`Missing referenced character record (${cid}).`);
    }
  }

  const collisions = detectTextCollisions(
    params.textObjects.filter((t) => t.panelId === params.panel.id),
    params.pageWidth,
    params.pageHeight
  );
  for (const c of collisions) {
    notes.push(`Lettering warning (${c.reason}): ${c.message}`);
  }

  return {
    status: notes.length > 0 ? "needs_review" : "passed",
    notes,
  };
}

function chooseClosestAspectRatio(w: number, h: number): string {
  const r = w / Math.max(1, h);
  if (r >= 1.55) return "16:9";
  if (r >= 1.2) return "4:3";
  if (r <= 0.65) return "9:16";
  if (r <= 0.85) return "3:4";
  return "1:1";
}

export async function generateComicPanelArtwork(params: {
  projectId: string;
  issueId: string;
  pageId: string;
  panelId: string;
  modelConfig?: ModelConfigPayload;
  customPrompt?: string;
}) {
  const imageMeta = resolveImageCapabilitiesMeta(params.modelConfig);

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, params.issueId), eq(comicIssues.projectId, params.projectId)));
  if (!issue) throw new Error("Comic issue not found");

  const [page] = await db
    .select()
    .from(comicPages)
    .where(and(eq(comicPages.id, params.pageId), eq(comicPages.issueId, params.issueId)));
  if (!page) throw new Error("Comic page not found");

  const [panel] = await db
    .select()
    .from(comicPanels)
    .where(and(eq(comicPanels.id, params.panelId), eq(comicPanels.pageId, params.pageId)));
  if (!panel) throw new Error("Comic panel not found");

  // Resolve stable character master references & optional costume overrides
  const charIds = Array.isArray(panel.characterIds)
    ? (panel.characterIds as string[])
    : [];
  const costumeMap: Record<string, string> = (() => {
    try {
      return panel.costumeOverridesJson ? JSON.parse(panel.costumeOverridesJson) : {};
    } catch {
      return {};
    }
  })();

  const refPaths: string[] = [];
  const refLabels: string[] = [];
  const referenceAssetIds: string[] = [];
  const visualCanons: string[] = [];

  if (charIds.length > 0) {
    const panelChars = await db
      .select()
      .from(characters)
      .where(and(eq(characters.projectId, params.projectId), inArray(characters.id, charIds)));

    const costumeIds = Object.values(costumeMap).filter(Boolean);
    const costumeRows =
      costumeIds.length > 0
        ? await db.select().from(characterCostumes).where(inArray(characterCostumes.id, costumeIds))
        : [];

    const approvedAssetIds = panelChars
      .map((c) => c.approvedAssetId)
      .filter((x): x is string => Boolean(x));
    const masterAssets =
      approvedAssetIds.length > 0
        ? await db.select().from(characterAssets).where(inArray(characterAssets.id, approvedAssetIds))
        : [];

    for (const ch of panelChars) {
      const custId = costumeMap[ch.id];
      const costume = custId ? costumeRows.find((co) => co.id === custId) : null;
      const masterAsset = ch.approvedAssetId
        ? masterAssets.find((a) => a.id === ch.approvedAssetId)
        : null;
      const resolvedPath =
        costume?.referenceImage || masterAsset?.fileUrl || ch.referenceImage || null;

      if (resolvedPath && fs.existsSync(path.resolve(resolvedPath))) {
        refPaths.push(resolvedPath);
        refLabels.push(ch.name);
        if (masterAsset?.id) referenceAssetIds.push(masterAsset.id);
      }

      visualCanons.push(
        `- ${ch.name}${ch.universeName ? ` (${ch.universeName})` : ""}: ${costume?.description || ch.visualHint || ch.description || ""}`
      );
    }
  }

  const caps = getImageModelCapabilities(imageMeta.protocol, imageMeta.modelId);

  const rects = resolvePagePanelRects({
    layoutId: page.layoutId,
    pageWidth: issue.pageWidth,
    pageHeight: issue.pageHeight,
    gutterPx: page.gutterPx,
    readingDirection: issue.readingDirection,
  });
  const rect = rects.find((r) => r.panelOrder === panel.panelOrder) ?? rects[0];
  const aspectRatio = rect ? chooseClosestAspectRatio(rect.w, rect.h) : "4:3";

  const basePrompt = (params.customPrompt || panel.prompt || panel.description).trim();
  const effectivePrompt = [
    basePrompt,
    visualCanons.length > 0 && !basePrompt.includes("Characters Present:")
      ? `Approved Character Canon:\n${visualCanons.join("\n")}`
      : "",
    "IMPORTANT: Render pure comic artwork ONLY without speech bubbles, captions, or embedded dialogue text.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const outDir = path.resolve(
    UPLOAD_DIR,
    "projects",
    params.projectId,
    "comics",
    params.issueId,
    "panels",
    params.panelId
  );
  fs.mkdirSync(outDir, { recursive: true });

  const provider = resolveImageProvider(params.modelConfig, outDir);
  const useRefs = caps.supportsReferenceConditioning && refPaths.length > 0;
  const generatedPath = await provider.generateImage(effectivePrompt, {
    aspectRatio,
    quality: "hd",
    ...(useRefs
      ? {
          referenceImages: refPaths.slice(0, Math.max(1, caps.maxReferenceImages)),
          referenceLabels: refLabels.slice(0, Math.max(1, caps.maxReferenceImages)),
        }
      : {}),
  });

  const storedRelPath = path
    .relative(process.cwd(), path.resolve(generatedPath))
    .replace(/\\/g, "/");

  const latestAsset = await db
    .select({ assetVersion: comicPanelAssets.assetVersion })
    .from(comicPanelAssets)
    .where(eq(comicPanelAssets.panelId, panel.id))
    .orderBy(desc(comicPanelAssets.assetVersion))
    .limit(1);

  const nextVer = (latestAsset[0]?.assetVersion ?? 0) + 1;
  const assetId = genId();
  const now = new Date();

  const pageTexts = await db
    .select()
    .from(comicTextObjects)
    .where(eq(comicTextObjects.pageId, page.id));

  const projectCharIds = new Set(
    (
      await db
        .select({ id: characters.id })
        .from(characters)
        .where(eq(characters.projectId, params.projectId))
    ).map((c) => c.id)
  );

  const qc = evaluatePanelQuality({
    panel,
    assetFileUrl: storedRelPath,
    existingCharIds: projectCharIds,
    panelRect: rect,
    pageWidth: issue.pageWidth,
    pageHeight: issue.pageHeight,
    textObjects: pageTexts as unknown as ComicTextObjectDTO[],
  });

  db.transaction((tx) => {
    tx.update(comicPanelAssets)
      .set({ isActive: 0, updatedAt: now })
      .where(eq(comicPanelAssets.panelId, panel.id))
      .run();

    tx.insert(comicPanelAssets)
      .values({
        id: assetId,
        panelId: panel.id,
        pageId: page.id,
        issueId: issue.id,
        projectId: params.projectId,
        assetVersion: nextVer,
        isActive: 1,
        isApproved: 0,
        status: "completed",
        prompt: effectivePrompt,
        fileUrl: storedRelPath,
        sourceType: "generated",
        modelProvider: imageMeta.protocol,
        modelId: imageMeta.modelId,
        referenceAssetIds,
        meta: {
          aspectRatio,
          referenceConditioningUsed: useRefs,
          attachedLabels: useRefs ? refLabels : [],
        },
        createdAt: now,
        updatedAt: now,
      })
      .run();

    tx.update(comicPanels)
      .set({
        prompt: effectivePrompt,
        activeAssetId: assetId,
        qualityStatus: qc.status,
        qualityNotes: JSON.stringify(qc.notes),
        status: "completed",
        updatedAt: now,
      })
      .where(eq(comicPanels.id, panel.id))
      .run();
  });

  const [createdAsset] = await db
    .select()
    .from(comicPanelAssets)
    .where(eq(comicPanelAssets.id, assetId));

  return {
    asset: createdAsset,
    quality: qc,
    capabilities: caps,
    referenceConditioningUsed: useRefs,
  };
}

export async function generateComicCoverArtwork(params: {
  projectId: string;
  issueId: string;
  modelConfig?: ModelConfigPayload;
  titleText: string;
  subtitleText?: string;
  issueBadgeText?: string;
  characterIds: string[];
  customPrompt?: string;
  typography?: ComicCoverTypography;
}) {
  const imageMeta = resolveImageCapabilitiesMeta(params.modelConfig);

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, params.issueId), eq(comicIssues.projectId, params.projectId)));
  if (!issue) throw new Error("Comic issue not found");

  const refPaths: string[] = [];
  const refLabels: string[] = [];
  const charDescs: string[] = [];

  if (params.characterIds.length > 0) {
    const featuredChars = await db
      .select()
      .from(characters)
      .where(
        and(
          eq(characters.projectId, params.projectId),
          inArray(characters.id, params.characterIds)
        )
      );
    for (const ch of featuredChars) {
      if (ch.referenceImage && fs.existsSync(path.resolve(ch.referenceImage))) {
        refPaths.push(ch.referenceImage);
        refLabels.push(ch.name);
      }
      charDescs.push(
        `- ${ch.name} (${ch.universeName || "Primary"}): ${ch.visualHint || ch.description || ""}`
      );
    }
  }

  const prompt = (
    params.customPrompt?.trim() ||
    [
      `DRAMATIC COMIC BOOK COVER ARTWORK — PURE ILLUSTRATION ONLY (NO TITLE TEXT, NO LOGOS, NO BARCODES, NO WORDS).`,
      `Comic Theme: ${params.titleText}. Visual Style: ${issue.visualStyle.replace(/_/g, " ")}.`,
      `Composition: Cinematic poster framing leaving clean dramatic atmospheric space in the top 22% for title masthead typography.`,
      charDescs.length > 0 ? `Featured Characters:\n${charDescs.join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")
  );

  const outDir = path.resolve(
    UPLOAD_DIR,
    "projects",
    params.projectId,
    "comics",
    params.issueId,
    "covers"
  );
  fs.mkdirSync(outDir, { recursive: true });

  const caps = getImageModelCapabilities(imageMeta.protocol, imageMeta.modelId);
  const useRefs = caps.supportsReferenceConditioning && refPaths.length > 0;
  const provider = resolveImageProvider(params.modelConfig, outDir);

  const generatedPath = await provider.generateImage(prompt, {
    aspectRatio: "3:4",
    quality: "hd",
    ...(useRefs
      ? {
          referenceImages: refPaths.slice(0, Math.max(1, caps.maxReferenceImages)),
          referenceLabels: refLabels.slice(0, Math.max(1, caps.maxReferenceImages)),
        }
      : {}),
  });

  const storedRelPath = path
    .relative(process.cwd(), path.resolve(generatedPath))
    .replace(/\\/g, "/");

  const latest = await db
    .select({ versionNum: comicCovers.versionNum })
    .from(comicCovers)
    .where(eq(comicCovers.issueId, issue.id))
    .orderBy(desc(comicCovers.versionNum))
    .limit(1);

  const nextVer = (latest[0]?.versionNum ?? 0) + 1;
  const coverId = genId();
  const now = new Date();

  db.transaction((tx) => {
    tx.update(comicCovers)
      .set({ isActive: 0, updatedAt: now })
      .where(eq(comicCovers.issueId, issue.id))
      .run();

    tx.insert(comicCovers)
      .values({
        id: coverId,
        issueId: issue.id,
        projectId: params.projectId,
        versionNum: nextVer,
        titleText: params.titleText.trim() || issue.title,
        subtitleText: params.subtitleText || "",
        issueBadgeText: params.issueBadgeText || `#${issue.issueNumber}`,
        characterIds: params.characterIds,
        prompt,
        artworkUrl: storedRelPath,
        renderedCoverUrl: null,
        sourceType: "generated",
        modelProvider: imageMeta.protocol,
        modelId: imageMeta.modelId,
        typographyJson: params.typography || {
          fontStyle: "impact_bold",
          titleColor: "#ffffff",
          accentColor: "#ef4444",
          layout: "top_banner",
        },
        isActive: 1,
        isApproved: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  const [created] = await db
    .select()
    .from(comicCovers)
    .where(eq(comicCovers.id, coverId));

  return created;
}

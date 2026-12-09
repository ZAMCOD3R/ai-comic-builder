import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characterAssets, characters, theoryInputs } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import {
  resolveImageCapabilitiesMeta,
  resolveImageProvider,
  type ModelConfigPayload,
} from "@/lib/ai/provider-factory";
import { getImageModelCapabilities } from "@/lib/ai/model-limits";
import { CHARACTER_SHEET_VIEWS, buildDefaultCharacterBible } from "./constants";
export { CHARACTER_SHEET_VIEWS };
import type { CharacterBible, CharacterSheetViewType } from "./types";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

export function buildCharacterSheetViewPrompt(params: {
  characterName: string;
  bible: CharacterBible;
  viewType: Exclude<CharacterSheetViewType, "composite_sheet" | "manual_upload">;
  projectVisualStyle?: string;
  hasMasterReference?: boolean;
}): string {
  const viewSpec =
    CHARACTER_SHEET_VIEWS.find((v) => v.viewType === params.viewType) ??
    CHARACTER_SHEET_VIEWS[0];
  const { identity, visualIdentity } = params.bible;
  const artStyle =
    visualIdentity.artStyle ||
    params.projectVisualStyle?.replace(/_/g, " ") ||
    "cinematic comic book illustration";

  return [
    `CHARACTER SHEET — VIEW: ${viewSpec.label.toUpperCase()}`,
    `Character: ${params.characterName}${identity.alias ? ` (Alias: ${identity.alias})` : ""}`,
    `Universe: ${identity.universe || "Primary"} | Role: ${identity.role.replace(/_/g, " ")}`,
    `\n=== ART STYLE & CONSISTENCY CONTRACT ===`,
    `Art Style: ${artStyle}. Honor this exact artistic medium with zero photorealistic drift unless explicitly requested.`,
    `Framing & View Requirement: ${viewSpec.framing}.`,
    params.hasMasterReference
      ? `CRITICAL REFERENCE LOCK: Match the attached Master Reference image strictly for facial structure, eyes, hair, body build, costume colors, emblems, and accessories.`
      : "",
    `\n=== VISUAL IDENTITY CANON ===`,
    `Face: ${visualIdentity.faceDescription || "Distinctive heroic comic proportions"}`,
    `Hair & Eyes: ${[visualIdentity.hairDetails, visualIdentity.eyeDetails].filter(Boolean).join(" | ") || "Consistent with description"}`,
    `Skin & Build: ${[visualIdentity.skinTone, visualIdentity.heightBuild, visualIdentity.bodyProportions].filter(Boolean).join(" | ") || "Balanced comic anatomy"}`,
    visualIdentity.distinguishingFeatures
      ? `Distinguishing Marks: ${visualIdentity.distinguishingFeatures}`
      : "",
    `Costume: ${visualIdentity.costumeDescription || "Signature outfit"}`,
    visualIdentity.costumeMaterials
      ? `Materials: ${visualIdentity.costumeMaterials}`
      : "",
    `Color Palette: ${visualIdentity.colorPalette || "Cohesive high-contrast comic palette"}`,
    visualIdentity.accessories || visualIdentity.weaponsOrTools
      ? `Accessories / Gear: ${[visualIdentity.accessories, visualIdentity.weaponsOrTools].filter(Boolean).join(" | ")}`
      : "",
    `\n=== STRICT QUALITY CONSTRAINTS ===`,
    `- Full anatomy cleanly framed inside borders: NO cropped head, NO cropped feet on full-body views, NO extra limbs, NO duplicate weapons, NO watermarks.`,
    `- Clean pure neutral/white studio backdrop (except Action Pose if dramatic atmosphere applies) with consistent costume detail across every angle.`,
  ]
    .filter(Boolean)
    .join("\n");
}

function parseCharacterBible(rawJson: string | null | undefined, charRow: typeof characters.$inferSelect): CharacterBible {
  try {
    const parsed = rawJson ? JSON.parse(rawJson) : {};
    return buildDefaultCharacterBible({
      ...parsed,
      name: charRow.name,
      universe: charRow.universeName || "",
      role: (charRow.role as CharacterBible["identity"]["role"]) || "supporting_hero",
    });
  } catch {
    return buildDefaultCharacterBible({
      name: charRow.name,
      universe: charRow.universeName || "",
      role: (charRow.role as CharacterBible["identity"]["role"]) || "supporting_hero",
    });
  }
}

function ensureLocalPng(srcPath: string): string {
  const abs = path.resolve(srcPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Generated image file not found on disk: ${srcPath}`);
  }
  return abs;
}

export async function generateCharacterSheetAsset(params: {
  projectId: string;
  characterId: string;
  viewType: Exclude<CharacterSheetViewType, "composite_sheet" | "manual_upload">;
  modelConfig?: ModelConfigPayload;
  aspectRatio?: string;
  costumeId?: string;
}) {
  const imageMeta = resolveImageCapabilitiesMeta(params.modelConfig);

  const [character] = await db
    .select()
    .from(characters)
    .where(
      and(
        eq(characters.id, params.characterId),
        eq(characters.projectId, params.projectId)
      )
    );

  if (!character) {
    throw new Error("Character not found");
  }

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, params.projectId));

  const bible = parseCharacterBible(character.bibleJson, character);
  const viewSpec =
    CHARACTER_SHEET_VIEWS.find((v) => v.viewType === params.viewType) ??
    CHARACTER_SHEET_VIEWS[0];
  const aspectRatio = params.aspectRatio || viewSpec.defaultAspectRatio;

  const caps = getImageModelCapabilities(imageMeta.protocol, imageMeta.modelId);

  // Locate active master reference for conditioning when generating secondary views
  let masterRefPath: string | null = null;
  if (params.viewType !== "master_portrait") {
    const [activeMaster] = await db
      .select()
      .from(characterAssets)
      .where(
        and(
          eq(characterAssets.characterId, character.id),
          eq(characterAssets.isMaster, 1),
          eq(characterAssets.isActive, 1),
          eq(characterAssets.status, "completed")
        )
      )
      .orderBy(desc(characterAssets.assetVersion))
      .limit(1);

    masterRefPath = activeMaster?.fileUrl || character.referenceImage || null;
  }

  const canAttachRef = Boolean(
    masterRefPath &&
      caps.supportsReferenceConditioning &&
      fs.existsSync(path.resolve(masterRefPath))
  );

  const prompt = buildCharacterSheetViewPrompt({
    characterName: character.name,
    bible,
    viewType: params.viewType,
    projectVisualStyle: theory?.visualStyle,
    hasMasterReference: canAttachRef || Boolean(masterRefPath),
  });

  // Track next assetVersion safely
  const existingForView = await db
    .select({ assetVersion: characterAssets.assetVersion })
    .from(characterAssets)
    .where(
      and(
        eq(characterAssets.characterId, character.id),
        eq(characterAssets.viewType, params.viewType)
      )
    )
    .orderBy(desc(characterAssets.assetVersion))
    .limit(1);

  const nextVersion = (existingForView[0]?.assetVersion ?? 0) + 1;
  const assetId = genId();
  const now = new Date();

  const sheetDir = path.resolve(
    UPLOAD_DIR,
    "projects",
    params.projectId,
    "characters",
    character.id
  );
  fs.mkdirSync(sheetDir, { recursive: true });

  const provider = resolveImageProvider(params.modelConfig, sheetDir);
  const rawGeneratedPath = await provider.generateImage(prompt, {
    aspectRatio,
    quality: "hd",
    ...(canAttachRef && masterRefPath
      ? {
          referenceImages: [masterRefPath],
          referenceLabels: [character.name],
        }
      : {}),
  });

  const absFile = ensureLocalPng(rawGeneratedPath);
  const storedRelPath = path
    .relative(process.cwd(), absFile)
    .replace(/\\/g, "/");

  db.transaction((tx) => {
    tx.update(characterAssets)
      .set({ isActive: 0, updatedAt: now })
      .where(
        and(
          eq(characterAssets.characterId, character.id),
          eq(characterAssets.viewType, params.viewType)
        )
      )
      .run();

    const makeMaster =
      params.viewType === "master_portrait" && !character.approvedAssetId ? 1 : 0;

    tx.insert(characterAssets)
      .values({
        id: assetId,
        characterId: character.id,
        projectId: params.projectId,
        viewType: params.viewType,
        costumeId: params.costumeId || null,
        assetVersion: nextVersion,
        isActive: 1,
        isMaster: makeMaster,
        approvalStatus: "draft",
        status: "completed",
        prompt,
        fileUrl: storedRelPath,
        sourceType: "generated",
        modelProvider: imageMeta.protocol,
        modelId: imageMeta.modelId,
        meta: {
          aspectRatio,
          conditionedOnMaster: canAttachRef,
        },
        createdAt: now,
        updatedAt: now,
      })
      .run();

    // Keep characters.referenceImage synced cleanly if character has no approved master yet
    if (makeMaster || !character.referenceImage) {
      let hist: string[] = [];
      try {
        hist = JSON.parse(character.referenceImageHistory || "[]");
      } catch {}
      if (!hist.includes(storedRelPath)) hist.push(storedRelPath);
      tx.update(characters)
        .set({
          referenceImage: storedRelPath,
          referenceImageHistory: JSON.stringify(hist),
          approvalStatus:
            character.approvalStatus === "approved"
              ? "approved"
              : "ready_for_review",
        })
        .where(eq(characters.id, character.id))
        .run();
    } else if (
      character.approvalStatus === "not_started" ||
      character.approvalStatus === "draft"
    ) {
      tx.update(characters)
        .set({ approvalStatus: "ready_for_review" })
        .where(eq(characters.id, character.id))
        .run();
    }
  });

  const [createdAsset] = await db
    .select()
    .from(characterAssets)
    .where(eq(characterAssets.id, assetId));

  return {
    asset: createdAsset,
    capabilities: caps,
  };
}

/**
 * Deterministically compose completed individual views into one side-by-side grid sheet
 * using local FFmpeg without modifying or deleting individual view assets.
 */
export async function composeCharacterSheetGrid(params: {
  projectId: string;
  characterId: string;
}) {
  const activeViews = await db
    .select()
    .from(characterAssets)
    .where(
      and(
        eq(characterAssets.characterId, params.characterId),
        eq(characterAssets.projectId, params.projectId),
        eq(characterAssets.isActive, 1),
        eq(characterAssets.status, "completed")
      )
    );

  const orderedPriority: CharacterSheetViewType[] = [
    "full_body_front",
    "three_quarter",
    "full_body_side",
    "full_body_back",
    "master_portrait",
    "face_closeup",
    "costume_ref",
    "expression_sheet",
    "action_pose",
  ];

  const panels = orderedPriority
    .map((vt) => activeViews.find((a) => a.viewType === vt && a.fileUrl))
    .filter((a): a is NonNullable<typeof a> => Boolean(a && a.fileUrl && fs.existsSync(path.resolve(a.fileUrl))))
    .slice(0, 4);

  if (panels.length < 2) {
    throw new Error(
      "At least 2 completed character views are needed to compose a multi-view sheet."
    );
  }

  const outDir = path.resolve(
    UPLOAD_DIR,
    "projects",
    params.projectId,
    "characters",
    params.characterId
  );
  fs.mkdirSync(outDir, { recursive: true });
  const outFilename = `composite-sheet-${genId()}.png`;
  const outAbs = path.join(outDir, outFilename);

  const args: string[] = ["-hide_banner", "-loglevel", "error", "-y"];
  const filterParts: string[] = [];
  panels.forEach((p, idx) => {
    args.push("-i", path.resolve(p.fileUrl!));
    filterParts.push(
      `[${idx}:v]format=rgba,scale=480:640:force_original_aspect_ratio=decrease,pad=480:640:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1[v${idx}]`
    );
  });
  const inputsConcat = panels.map((_, idx) => `[v${idx}]`).join("");
  filterParts.push(`${inputsConcat}hstack=inputs=${panels.length}[out]`);
  args.push("-filter_complex", filterParts.join(";"), "-map", "[out]", "-frames:v", "1", outAbs);

  execFileSync("ffmpeg", args, { stdio: "pipe" });

  const relUrl = path.relative(process.cwd(), outAbs).replace(/\\/g, "/");
  const existingComp = await db
    .select({ assetVersion: characterAssets.assetVersion })
    .from(characterAssets)
    .where(
      and(
        eq(characterAssets.characterId, params.characterId),
        eq(characterAssets.viewType, "composite_sheet")
      )
    )
    .orderBy(desc(characterAssets.assetVersion))
    .limit(1);

  const nextVersion = (existingComp[0]?.assetVersion ?? 0) + 1;
  const assetId = genId();
  const now = new Date();

  db.transaction((tx) => {
    tx.update(characterAssets)
      .set({ isActive: 0, updatedAt: now })
      .where(
        and(
          eq(characterAssets.characterId, params.characterId),
          eq(characterAssets.viewType, "composite_sheet")
        )
      )
      .run();

    tx.insert(characterAssets)
      .values({
        id: assetId,
        characterId: params.characterId,
        projectId: params.projectId,
        viewType: "composite_sheet",
        assetVersion: nextVersion,
        isActive: 1,
        isMaster: 0,
        approvalStatus: "draft",
        status: "completed",
        prompt: `Composite sheet assembled from ${panels.map((p) => p.viewType).join(", ")}`,
        fileUrl: relUrl,
        sourceType: "composed",
        meta: {
          panelAssetIds: panels.map((p) => p.id),
          panelViews: panels.map((p) => p.viewType),
        },
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  const [created] = await db
    .select()
    .from(characterAssets)
    .where(eq(characterAssets.id, assetId));

  return created;
}

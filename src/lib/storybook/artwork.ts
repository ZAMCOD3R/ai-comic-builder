import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characters, storybookBlocks, storybookDocuments, worldBibles } from "@/lib/db/schema";
import type { AIProvider } from "@/lib/ai/types";
import { isSafeUploadPath } from "@/lib/upload-validation";
import type { StorybookPanelSlot, StorybookVersionEntry } from "./types";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function localReference(pathValue?: string | null): string | null {
  if (!pathValue) return null;
  const absolute = path.resolve(pathValue);
  return isSafeUploadPath(absolute, UPLOAD_DIR) && fs.existsSync(absolute) ? absolute : null;
}

export async function generateStorybookArtwork(params: {
  ai: AIProvider;
  projectId: string;
  bookId: string;
  blockId: string;
  panelOrder?: number;
  modelProvider: string;
  modelId: string;
}) {
  const [block] = await db
    .select()
    .from(storybookBlocks)
    .where(
      and(
        eq(storybookBlocks.id, params.blockId),
        eq(storybookBlocks.bookId, params.bookId),
        eq(storybookBlocks.projectId, params.projectId)
      )
    );
  const [book] = await db
    .select()
    .from(storybookDocuments)
    .where(
      and(
        eq(storybookDocuments.id, params.bookId),
        eq(storybookDocuments.projectId, params.projectId)
      )
    );
  if (!block || !book) throw new Error("Storybook block not found");
  if (block.status === "generating") throw new Error("Artwork generation is already in progress");

  const panels = asArray<StorybookPanelSlot>(block.panelsJson);
  const targetPanel = params.panelOrder
    ? panels.find((panel) => panel.panelOrder === params.panelOrder)
    : undefined;
  if (params.panelOrder && !targetPanel) throw new Error("Panel slot not found");

  const characterIds = targetPanel?.characterIds.length
    ? targetPanel.characterIds
    : asArray<string>(block.characterIds);
  const projectCharacters = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, params.projectId));
  const selectedCharacters = projectCharacters.filter((character) =>
    characterIds.includes(character.id)
  );
  const [world] = block.worldId
    ? await db.select().from(worldBibles).where(eq(worldBibles.id, block.worldId)).limit(1)
    : [];
  const references = selectedCharacters
    .map((character) => localReference(character.referenceImage))
    .filter((value): value is string => Boolean(value))
    .slice(0, 4);

  const pureArtPrompt = [
    `Create a premium editorial comic illustration in ${book.visualStyle} style.`,
    targetPanel?.prompt || block.visualPrompt,
    `Camera: ${targetPanel?.cameraAngle || block.cameraAngle}. Mood: ${block.mood}.`,
    world
      ? `World continuity: ${world.universeName}; ${world.architecturalStyle}; ${world.atmosphere}; lighting ${world.lighting}; palette ${world.dominantColors}.`
      : "",
    selectedCharacters.length
      ? `Character continuity: ${selectedCharacters
          .map(
            (character) =>
              `${character.name} (${character.visualHint || character.description || character.role || "character"})`
          )
          .join("; ")}. Match supplied reference images exactly where available.`
      : "",
    "PURE ARTWORK ONLY. No title, no letters, no speech bubbles, no captions, no watermark, no logo, no readable text.",
  ]
    .filter(Boolean)
    .join("\n");

  const previousStatus = block.status;
  await db
    .update(storybookBlocks)
    .set({ status: "generating", updatedAt: new Date() })
    .where(eq(storybookBlocks.id, block.id));

  try {
    const generatedPath = await params.ai.generateImage(pureArtPrompt, {
      aspectRatio: params.panelOrder ? "3:4" : "4:3",
      referenceImages: references,
      referenceLabels: selectedCharacters.slice(0, references.length).map((character) => character.name),
    });
    const absolute = path.resolve(generatedPath);
    if (!isSafeUploadPath(absolute, UPLOAD_DIR) || !fs.existsSync(absolute)) {
      throw new Error("Image provider did not save artwork inside the configured upload directory");
    }
    const storedPath = path.relative(process.cwd(), absolute).replace(/\\/g, "/");
    const createdAt = new Date().toISOString();

    if (targetPanel) {
      const versions = asArray<StorybookVersionEntry>(targetPanel.versions);
      const entry: StorybookVersionEntry = {
        version: versions.length + 1,
        imageUrl: storedPath,
        sourceType: "generated",
        prompt: pureArtPrompt,
        modelProvider: params.modelProvider,
        modelId: params.modelId,
        createdAt,
      };
      const nextPanels = panels.map((panel) =>
        panel.panelOrder === targetPanel.panelOrder
          ? { ...panel, imageUrl: storedPath, versions: [...versions, entry] }
          : panel
      );
      const allReady = nextPanels.every((panel) => Boolean(panel.imageUrl));
      await db
        .update(storybookBlocks)
        .set({
          panelsJson: nextPanels,
          status: allReady ? "ready" : "planned",
          updatedAt: new Date(),
        })
        .where(eq(storybookBlocks.id, block.id));
      return { imageUrl: storedPath, panelOrder: targetPanel.panelOrder, version: entry.version };
    }

    const versions = asArray<StorybookVersionEntry>(block.versionsJson);
    const entry: StorybookVersionEntry = {
      version: versions.length + 1,
      imageUrl: storedPath,
      sourceType: "generated",
      prompt: pureArtPrompt,
      modelProvider: params.modelProvider,
      modelId: params.modelId,
      createdAt,
    };
    await db
      .update(storybookBlocks)
      .set({
        imageUrl: storedPath,
        versionsJson: [...versions, entry],
        status: "ready",
        updatedAt: new Date(),
      })
      .where(eq(storybookBlocks.id, block.id));
    return { imageUrl: storedPath, version: entry.version };
  } catch (error) {
    await db
      .update(storybookBlocks)
      .set({ status: previousStatus, updatedAt: new Date() })
      .where(eq(storybookBlocks.id, block.id));
    throw error;
  }
}

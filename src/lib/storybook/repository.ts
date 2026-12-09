import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  storybookBlocks,
  storybookChapters,
  storybookDocuments,
  worldBibles,
} from "@/lib/db/schema";
import { normalizeLanguage } from "@/lib/language";
import type {
  StorybookBlockDTO,
  StorybookBlockType,
  StorybookBundleDTO,
  StorybookDialogueLine,
  StorybookPanelSlot,
  StorybookQualityReport,
  StorybookVersionEntry,
} from "./types";

function jsonArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export async function listStorybookDocuments(projectId: string) {
  return db
    .select()
    .from(storybookDocuments)
    .where(eq(storybookDocuments.projectId, projectId))
    .orderBy(desc(storybookDocuments.createdAt));
}

export async function loadStorybookBundle(
  projectId: string,
  bookId?: string
): Promise<StorybookBundleDTO | null> {
  const [document] = await db
    .select()
    .from(storybookDocuments)
    .where(
      bookId
        ? and(
            eq(storybookDocuments.id, bookId),
            eq(storybookDocuments.projectId, projectId)
          )
        : eq(storybookDocuments.projectId, projectId)
    )
    .orderBy(desc(storybookDocuments.createdAt))
    .limit(1);

  if (!document) return null;

  const [chapterRows, blockRows, worldRows, characterRows] = await Promise.all([
    db
      .select()
      .from(storybookChapters)
      .where(
        and(
          eq(storybookChapters.bookId, document.id),
          eq(storybookChapters.projectId, projectId)
        )
      )
      .orderBy(asc(storybookChapters.chapterOrder)),
    db
      .select()
      .from(storybookBlocks)
      .where(
        and(
          eq(storybookBlocks.bookId, document.id),
          eq(storybookBlocks.projectId, projectId)
        )
      )
      .orderBy(asc(storybookBlocks.blockOrder)),
    db
      .select()
      .from(worldBibles)
      .where(eq(worldBibles.projectId, projectId)),
    db.select().from(characters).where(eq(characters.projectId, projectId)),
  ]);

  const blocksByChapter = new Map<string, StorybookBlockDTO[]>();
  for (const row of blockRows) {
    const block: StorybookBlockDTO = {
      id: row.id,
      chapterId: row.chapterId,
      bookId: row.bookId,
      projectId: row.projectId,
      blockOrder: row.blockOrder,
      blockType: row.blockType as StorybookBlockType,
      title: row.title,
      textContent: row.textContent,
      caption: row.caption,
      dialogueJson: jsonArray<StorybookDialogueLine>(row.dialogueJson),
      characterIds: jsonArray<string>(row.characterIds),
      worldId: row.worldId,
      visualPrompt: row.visualPrompt,
      cameraAngle: row.cameraAngle,
      mood: row.mood,
      panelCount: row.panelCount,
      panelsJson: jsonArray<StorybookPanelSlot>(row.panelsJson),
      imageUrl: row.imageUrl,
      versionsJson: jsonArray<StorybookVersionEntry>(row.versionsJson),
      qualityStatus: row.qualityStatus as StorybookBlockDTO["qualityStatus"],
      qualityNotes: jsonArray<string>(row.qualityNotes),
      status: row.status,
    };
    const blocks = blocksByChapter.get(row.chapterId) ?? [];
    blocks.push(block);
    blocksByChapter.set(row.chapterId, blocks);
  }

  return {
    document: {
      id: document.id,
      projectId: document.projectId,
      storyVersionId: document.storyVersionId,
      title: document.title,
      subtitle: document.subtitle,
      language: normalizeLanguage(document.language),
      visualStyle: document.visualStyle,
      status: document.status,
      coverImageUrl: document.coverImageUrl,
      coverCaption: document.coverCaption,
      creditsText: document.creditsText,
      qcReportJson:
        document.qcReportJson && typeof document.qcReportJson === "object"
          ? (document.qcReportJson as StorybookQualityReport)
          : {},
      latestPdfUrl: document.latestPdfUrl,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    },
    chapters: chapterRows.map((chapter) => ({
      id: chapter.id,
      bookId: chapter.bookId,
      projectId: chapter.projectId,
      chapterOrder: chapter.chapterOrder,
      heading: chapter.heading,
      summary: chapter.summary,
      blocks: blocksByChapter.get(chapter.id) ?? [],
    })),
    worlds: worldRows.map((world) => ({
      id: world.id,
      projectId: world.projectId,
      universeName: world.universeName,
      architecturalStyle: world.architecturalStyle,
      landscape: world.landscape,
      atmosphere: world.atmosphere,
      lighting: world.lighting,
      timeOfDay: world.timeOfDay,
      dominantColors: world.dominantColors,
      techOrMagic: world.techOrMagic,
      hazards: world.hazards,
      storyRelevance: world.storyRelevance,
      visualMotifs: jsonArray<string>(world.visualMotifs),
      referenceImageUrl: world.referenceImageUrl,
    })),
    characters: characterRows.map((character) => ({
      id: character.id,
      name: character.name,
      role: character.role ?? "character",
      universeName: character.universeName ?? "Primary",
      referenceImage: character.referenceImage,
    })),
  };
}

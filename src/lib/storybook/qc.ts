import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { storybookBlocks, storybookDocuments } from "@/lib/db/schema";
import type {
  StorybookBlockDTO,
  StorybookBundleDTO,
  StorybookQualityCheckItem,
  StorybookQualityReport,
} from "./types";

function isVisual(block: StorybookBlockDTO): boolean {
  return block.blockType !== "narration" && block.blockType !== "dialogue_sequence";
}

function blockHasArtwork(block: StorybookBlockDTO): boolean {
  if (block.blockType === "panel_sequence_2" || block.blockType === "panel_sequence_3") {
    return (
      block.panelsJson.length === block.panelCount &&
      block.panelsJson.every((panel) => Boolean(panel.imageUrl))
    );
  }
  return !isVisual(block) || Boolean(block.imageUrl);
}

export async function runStorybookQualityChecks(
  bundle: StorybookBundleDTO
): Promise<StorybookQualityReport> {
  const blocks = bundle.chapters.flatMap((chapter) => chapter.blocks);
  const visibleText = [
    bundle.document.title,
    bundle.document.subtitle,
    ...bundle.chapters.flatMap((chapter) => [
      chapter.heading,
      chapter.summary,
      ...chapter.blocks.flatMap((block) => [
        block.title,
        block.textContent,
        block.caption,
        ...block.dialogueJson.map((line) => line.text),
        ...block.panelsJson.flatMap((panel) => [
          panel.caption,
          ...panel.dialogueLines.map((line) => line.text),
        ]),
      ]),
    ]),
  ]
    .filter(Boolean)
    .join(" ");

  const missingArt = blocks.filter((block) => isVisual(block) && !blockHasArtwork(block));
  const emptyNarrative = blocks.filter(
    (block) =>
      !block.textContent.trim() &&
      !block.caption.trim() &&
      block.dialogueJson.length === 0 &&
      block.panelsJson.every(
        (panel) => !panel.caption.trim() && panel.dialogueLines.length === 0
      )
  );
  const blockTypes = new Set(blocks.map((block) => block.blockType));
  const promptTextLeaks = blocks.filter((block) => {
    const stripped = block.visualPrompt.replace(
      /\b(?:no|without|avoid|free of|zero|never(?:\s+include)?)\s+(?:any\s+|embedded\s+)?(?:speech bubbles?|caption text|watermarks?|title text|written words?|text|lettering)/gi,
      ""
    );
    return /(speech bubble|caption text|watermark|title text|written words)/i.test(stripped);
  });
  const hasTelugu = /[\u0C00-\u0C7F]/.test(visibleText);
  const hasDevanagari = /[\u0900-\u097F]/.test(visibleText);
  const languagePassed =
    bundle.document.language === "te"
      ? hasTelugu
      : bundle.document.language === "hi-Latn"
        ? !hasDevanagari
        : true;

  const checks: StorybookQualityCheckItem[] = [
    {
      key: "structure",
      label: "Chapters and ordered blocks",
      passed: bundle.chapters.length > 0 && blocks.length > 0,
      detail: `${bundle.chapters.length} chapters, ${blocks.length} blocks`,
    },
    {
      key: "artwork",
      label: "Planned artwork is present",
      passed: missingArt.length === 0,
      detail:
        missingArt.length === 0
          ? "Every visual block has artwork"
          : `${missingArt.length} visual block(s) still need artwork`,
    },
    {
      key: "narrative",
      label: "Blocks contain readable story content",
      passed: emptyNarrative.length === 0,
      detail:
        emptyNarrative.length === 0
          ? "Narrative and captions are populated"
          : `${emptyNarrative.length} block(s) have no reader-facing text`,
    },
    {
      key: "layout_variety",
      label: "Editorial layout variety",
      passed: blockTypes.size >= Math.min(3, blocks.length),
      detail: `${blockTypes.size} distinct block style(s)`,
    },
    {
      key: "language",
      label: "Selected content language",
      passed: languagePassed,
      detail:
        bundle.document.language === "te"
          ? "Telugu Unicode text is required"
          : bundle.document.language === "hi-Latn"
            ? "Roman Hindi must use Latin script, not Devanagari"
            : "English content selected",
    },
    {
      key: "art_text_separation",
      label: "Artwork prompts keep text in the layout layer",
      passed: promptTextLeaks.length === 0,
      detail:
        promptTextLeaks.length === 0
          ? "No embedded lettering request detected"
          : `${promptTextLeaks.length} prompt(s) may request embedded text`,
    },
  ];

  const flaggedBlockIds = [
    ...new Set([
      ...missingArt.map((block) => block.id),
      ...emptyNarrative.map((block) => block.id),
      ...promptTextLeaks.map((block) => block.id),
    ]),
  ];
  const report: StorybookQualityReport = {
    overallStatus: checks.every((check) => check.passed) ? "passed" : "needs_review",
    checkedAt: new Date().toISOString(),
    checks,
    flaggedBlockIds,
  };

  for (const block of blocks) {
    const notes = checks
      .filter((check) => !check.passed && flaggedBlockIds.includes(block.id))
      .map((check) => check.detail);
    await db
      .update(storybookBlocks)
      .set({
        qualityStatus: notes.length > 0 ? "needs_review" : "passed",
        qualityNotes: notes,
        updatedAt: new Date(),
      })
      .where(eq(storybookBlocks.id, block.id));
  }
  await db
    .update(storybookDocuments)
    .set({ qcReportJson: report, updatedAt: new Date() })
    .where(eq(storybookDocuments.id, bundle.document.id));

  return report;
}

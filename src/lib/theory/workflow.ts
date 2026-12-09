import { db } from "@/lib/db";
import {
  characters,
  projects,
  storyFoundations,
  theoryAnalyses,
  theoryInputs,
} from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import type { TheoryWorkflowStage, WorkflowStatusSummary } from "./types";

/**
 * Compute durable server-side workflow status & enforce stage progression rules.
 * Also persists projects.theoryWorkflowStage to match actual DB truth.
 */
export async function syncTheoryWorkflowState(
  projectId: string
): Promise<WorkflowStatusSummary> {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) {
    throw new Error("Project not found");
  }

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, projectId));

  const [latestAnalysis] = await db
    .select()
    .from(theoryAnalyses)
    .where(eq(theoryAnalyses.projectId, projectId))
    .orderBy(desc(theoryAnalyses.createdAt))
    .limit(1);

  const stories = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.projectId, projectId))
    .orderBy(desc(storyFoundations.versionNum));

  const approvedStory = project.approvedStoryVersionId
    ? stories.find((s) => s.id === project.approvedStoryVersionId) ??
      stories.find((s) => s.status === "approved")
    : stories.find((s) => s.status === "approved");

  const projectChars = await db
    .select({
      id: characters.id,
      approvalStatus: characters.approvalStatus,
      approvedAssetId: characters.approvedAssetId,
      isStale: characters.isStale,
    })
    .from(characters)
    .where(eq(characters.projectId, projectId));

  const hasTheory = Boolean(theory && theory.rawTheory.trim().length > 0);
  const hasAnalysis = Boolean(latestAnalysis);
  const theoryIsStaleComparedToAnalysis = Boolean(
    hasTheory &&
      latestAnalysis &&
      theory!.rawTheoryHash &&
      latestAnalysis.rawTheoryHash &&
      theory!.rawTheoryHash !== latestAnalysis.rawTheoryHash
  );
  const hasStoryDraft = stories.length > 0;
  const hasApprovedStory = Boolean(approvedStory);
  const approvedStoryEditedSinceApproval = Boolean(approvedStory?.editedAfterApproval === 1);
  const characterCount = projectChars.length;
  const approvedCharacterCount = projectChars.filter(
    (c) => c.approvalStatus === "approved" && Boolean(c.approvedAssetId)
  ).length;
  const staleCharacterCount = projectChars.filter((c) => c.isStale === 1).length;

  const blockingReasons: string[] = [];
  if (!hasTheory) blockingReasons.push("Theory text is required.");
  if (!hasAnalysis) blockingReasons.push("Theory analysis has not been completed.");
  if (!hasApprovedStory) blockingReasons.push("Story Foundation must be explicitly approved.");
  if (characterCount === 0) {
    blockingReasons.push("Extract or create at least one character.");
  } else if (approvedCharacterCount < characterCount) {
    blockingReasons.push(
      `${characterCount - approvedCharacterCount} character(s) still require visual sheet approval.`
    );
  }
  if (staleCharacterCount > 0) {
    blockingReasons.push(
      `${staleCharacterCount} character(s) are marked stale due to post-approval story edits.`
    );
  }

  const readyForComicPlanning =
    hasTheory &&
    hasApprovedStory &&
    characterCount > 0 &&
    approvedCharacterCount === characterCount;

  let stage: TheoryWorkflowStage = "theory";
  if (readyForComicPlanning) {
    stage = "ready_for_comic_planning";
  } else if (characterCount > 0 && approvedCharacterCount > 0) {
    stage = "character_sheets";
  } else if (characterCount > 0) {
    stage = "character_bible";
  } else if (hasApprovedStory) {
    stage = "story_approved";
  } else if (hasStoryDraft) {
    stage = "story_draft";
  } else if (hasAnalysis) {
    stage = "analysis";
  }

  if (project.theoryWorkflowStage !== stage) {
    await db
      .update(projects)
      .set({ theoryWorkflowStage: stage, updatedAt: new Date() })
      .where(eq(projects.id, projectId));
  }

  return {
    stage,
    hasTheory,
    theoryIsStaleComparedToAnalysis,
    hasAnalysis,
    hasStoryDraft,
    hasApprovedStory,
    approvedStoryEditedSinceApproval,
    characterCount,
    approvedCharacterCount,
    staleCharacterCount,
    readyForComicPlanning,
    blockingReasons,
  };
}

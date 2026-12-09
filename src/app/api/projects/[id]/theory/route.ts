import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  projects,
  storyFoundations,
  theoryAnalyses,
  theoryInputs,
} from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import { hashTheoryInput } from "@/lib/theory/validators";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";
import { normalizeLanguage, type SupportedLanguage } from "@/lib/language";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, projectId));

  const analyses = await db
    .select()
    .from(theoryAnalyses)
    .where(eq(theoryAnalyses.projectId, projectId))
    .orderBy(desc(theoryAnalyses.createdAt))
    .limit(5);

  const storyVersions = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.projectId, projectId))
    .orderBy(desc(storyFoundations.versionNum));

  const activeApprovedStory =
    (project.approvedStoryVersionId
      ? storyVersions.find((s) => s.id === project.approvedStoryVersionId)
      : undefined) ??
    storyVersions.find((s) => s.status === "approved") ??
    null;

  const workflow = await syncTheoryWorkflowState(projectId);

  return NextResponse.json({
    project: {
      id: project.id,
      title: project.title,
      creationMode: project.creationMode,
      theoryWorkflowStage: workflow.stage,
      approvedStoryVersionId: project.approvedStoryVersionId,
      language: normalizeLanguage(project.language),
    },
    workflow,
    theory: theory ?? null,
    latestAnalysis: analyses[0] ?? null,
    analyses,
    storyVersions,
    activeApprovedStory,
  });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    title: string;
    rawTheory: string;
    genre: string;
    tone: string;
    visualStyle: string;
    storyLength: string;
    language: SupportedLanguage;
    referenceImageUrl: string;
    universeNotes: string;
    characterNotes: string;
    additionalInstructions: string;
    requireTheory: boolean;
  }>;

  const rawTheory = typeof body.rawTheory === "string" ? body.rawTheory : "";
  if (body.requireTheory && rawTheory.trim().length === 0) {
    return NextResponse.json(
      { error: "Theory text cannot be empty" },
      { status: 400 }
    );
  }

  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : project.title;

  const [existing] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, projectId));

  const now = new Date();
  const nextRawTheory =
    body.rawTheory !== undefined ? rawTheory : existing?.rawTheory ?? "";
  const nextHash = hashTheoryInput(nextRawTheory);
  const language = normalizeLanguage(body.language ?? existing?.language ?? project.language);

  let saved;
  if (existing) {
    [saved] = await db
      .update(theoryInputs)
      .set({
        title,
        rawTheory: nextRawTheory,
        genre: body.genre ?? existing.genre,
        tone: body.tone ?? existing.tone,
        visualStyle: body.visualStyle ?? existing.visualStyle,
        storyLength: body.storyLength ?? existing.storyLength,
        language,
        referenceImageUrl: body.referenceImageUrl ?? existing.referenceImageUrl,
        universeNotes: body.universeNotes ?? existing.universeNotes,
        characterNotes: body.characterNotes ?? existing.characterNotes,
        additionalInstructions:
          body.additionalInstructions ?? existing.additionalInstructions,
        rawTheoryHash: nextHash,
        updatedAt: now,
      })
      .where(eq(theoryInputs.id, existing.id))
      .returning();
  } else {
    [saved] = await db
      .insert(theoryInputs)
      .values({
        id: genId(),
        projectId,
        title,
        rawTheory: nextRawTheory,
        genre: body.genre || "superhero",
        tone: body.tone || "cinematic",
        visualStyle: body.visualStyle || "american_comic",
        storyLength: body.storyLength || "medium_issue",
        language,
        referenceImageUrl: body.referenceImageUrl || "",
        universeNotes: body.universeNotes || "",
        characterNotes: body.characterNotes || "",
        additionalInstructions: body.additionalInstructions || "",
        rawTheoryHash: nextHash,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
  }

  // Keep project title & creation_mode synced cleanly
  if (
    title !== project.title ||
    project.creationMode !== "theory_to_comic" ||
    project.language !== language
  ) {
    await db
      .update(projects)
      .set({
        title,
        creationMode: "theory_to_comic",
        language,
        updatedAt: now,
      })
      .where(eq(projects.id, projectId));
  }

  const workflow = await syncTheoryWorkflowState(projectId);
  return NextResponse.json({ theory: saved, workflow });
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  characters,
  projects,
  storyFoundations,
  theoryAnalyses,
  theoryInputs,
} from "@/lib/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import {
  generateStoryFoundationWithAI,
  type RegeneratableStorySection,
} from "@/lib/theory/story-generator";
import { validateTheoryAnalysisJson } from "@/lib/theory/validators";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";
import type { StoryFoundationPayload } from "@/lib/theory/types";

function toPayload(row: typeof storyFoundations.$inferSelect): StoryFoundationPayload {
  return {
    title: row.title,
    logline: row.logline,
    premise: row.premise,
    synopsis: row.synopsis,
    storyWorld: row.storyWorld,
    centralConflict: row.centralConflict,
    characterMotivations: (row.characterMotivations || []) as StoryFoundationPayload["characterMotivations"],
    storyStructure: (row.storyStructure || {
      beginning: "",
      middle: "",
      climax: "",
      resolution: "",
    }) as StoryFoundationPayload["storyStructure"],
    plotBeats: (row.plotBeats || []) as StoryFoundationPayload["plotBeats"],
    emotionalArc: (row.emotionalArc || []) as StoryFoundationPayload["emotionalArc"],
    visualDirection: (row.visualDirection || {
      artStyle: "",
      colorPalette: "",
      cameraLanguage: "",
      atmosphere: "",
      universeContrastNotes: "",
    }) as StoryFoundationPayload["visualDirection"],
    issueOutline: (row.issueOutline || []) as StoryFoundationPayload["issueOutline"],
  };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    modelConfig?: ModelConfigPayload;
    qualityMode?: "draft" | "final";
    section?: RegeneratableStorySection;
    baseVersionId?: string;
  };

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, projectId));
  if (!theory || !theory.rawTheory.trim()) {
    return NextResponse.json({ error: "Theory input not found" }, { status: 400 });
  }

  const [latestAnalysis] = await db
    .select()
    .from(theoryAnalyses)
    .where(eq(theoryAnalyses.projectId, projectId))
    .orderBy(desc(theoryAnalyses.createdAt))
    .limit(1);

  if (!latestAnalysis) {
    return NextResponse.json(
      { error: "Analyze the theory before generating a Story Foundation." },
      { status: 409 }
    );
  }

  let existingDraft: StoryFoundationPayload | null = null;
  if (body.section && body.section !== "all" && body.baseVersionId) {
    const [baseRow] = await db
      .select()
      .from(storyFoundations)
      .where(
        and(
          eq(storyFoundations.id, body.baseVersionId),
          eq(storyFoundations.projectId, projectId)
        )
      );
    if (baseRow) existingDraft = toPayload(baseRow);
  }

  try {
    const ai = resolveAIProvider(
      body.modelConfig,
      "narrative_expansion",
      body.qualityMode
    );
    const validatedAnalysis = validateTheoryAnalysisJson({
      title: theory.title,
      premise: latestAnalysis.premise,
      mainConflict: latestAnalysis.mainConflict,
      genreTags: latestAnalysis.genreTags,
      toneTags: latestAnalysis.toneTags,
      universes: latestAnalysis.universes,
      entities: latestAnalysis.entities,
      factions: latestAnalysis.factions,
      locations: latestAnalysis.locations,
      relationships: latestAnalysis.relationships,
      themes: latestAnalysis.themes,
      plotBeats: latestAnalysis.plotBeats,
      visualRequirements: latestAnalysis.visualRequirements,
      ambiguities: latestAnalysis.ambiguities,
      userFacts: latestAnalysis.userFacts,
      aiSuggestions: latestAnalysis.aiSuggestions,
    });

    const story = await generateStoryFoundationWithAI({
      ai,
      theory: {
        id: theory.id,
        projectId,
        title: theory.title,
        rawTheory: theory.rawTheory,
        genre: theory.genre,
        tone: theory.tone,
        visualStyle: theory.visualStyle,
        storyLength: theory.storyLength,
        language: theory.language as "en" | "te" | "hi-Latn",
        referenceImageUrl: theory.referenceImageUrl ?? "",
        universeNotes: theory.universeNotes ?? "",
        characterNotes: theory.characterNotes ?? "",
        additionalInstructions: theory.additionalInstructions ?? "",
        rawTheoryHash: theory.rawTheoryHash ?? "",
      },
      analysis: validatedAnalysis,
      analysisId: latestAnalysis.id,
      existingDraft,
      section: body.section,
    });

    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ story, workflow }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Story foundation generation failed";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    versionId: string;
    restoreVersionId: string;
    title: string;
    logline: string;
    premise: string;
    synopsis: string;
    storyWorld: string;
    centralConflict: string;
    characterMotivations: unknown;
    storyStructure: unknown;
    plotBeats: unknown;
    emotionalArc: unknown;
    visualDirection: unknown;
    issueOutline: unknown;
  }>;

  if (body.restoreVersionId) {
    const [target] = await db
      .select()
      .from(storyFoundations)
      .where(
        and(
          eq(storyFoundations.id, body.restoreVersionId),
          eq(storyFoundations.projectId, projectId)
        )
      );
    if (!target) {
      return NextResponse.json({ error: "Story version not found" }, { status: 404 });
    }
    const [latest] = await db
      .select({ versionNum: storyFoundations.versionNum })
      .from(storyFoundations)
      .where(eq(storyFoundations.projectId, projectId))
      .orderBy(desc(storyFoundations.versionNum))
      .limit(1);
    const nextNum = (latest?.versionNum ?? 0) + 1;
    const now = new Date();
    const { id: genId } = await import("@/lib/id");
    const [restored] = await db
      .insert(storyFoundations)
      .values({
        id: genId(),
        projectId,
        versionNum: nextNum,
        label: `v${nextNum} (restored from v${target.versionNum})`,
        status: "draft",
        sourceAnalysisId: target.sourceAnalysisId,
        title: target.title,
        logline: target.logline,
        premise: target.premise,
        synopsis: target.synopsis,
        storyWorld: target.storyWorld,
        centralConflict: target.centralConflict,
        characterMotivations: target.characterMotivations,
        storyStructure: target.storyStructure,
        plotBeats: target.plotBeats,
        emotionalArc: target.emotionalArc,
        visualDirection: target.visualDirection,
        issueOutline: target.issueOutline,
        editedAfterApproval: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ story: restored, workflow });
  }

  if (!body.versionId) {
    return NextResponse.json({ error: "versionId is required" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(storyFoundations)
    .where(
      and(
        eq(storyFoundations.id, body.versionId),
        eq(storyFoundations.projectId, projectId)
      )
    );
  if (!existing) {
    return NextResponse.json({ error: "Story version not found" }, { status: 404 });
  }

  const now = new Date();
  const isApprovedRow = existing.status === "approved";

  const [updated] = await db
    .update(storyFoundations)
    .set({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.logline !== undefined && { logline: body.logline }),
      ...(body.premise !== undefined && { premise: body.premise }),
      ...(body.synopsis !== undefined && { synopsis: body.synopsis }),
      ...(body.storyWorld !== undefined && { storyWorld: body.storyWorld }),
      ...(body.centralConflict !== undefined && {
        centralConflict: body.centralConflict,
      }),
      ...(body.characterMotivations !== undefined && {
        characterMotivations: body.characterMotivations,
      }),
      ...(body.storyStructure !== undefined && { storyStructure: body.storyStructure }),
      ...(body.plotBeats !== undefined && { plotBeats: body.plotBeats }),
      ...(body.emotionalArc !== undefined && { emotionalArc: body.emotionalArc }),
      ...(body.visualDirection !== undefined && {
        visualDirection: body.visualDirection,
      }),
      ...(body.issueOutline !== undefined && { issueOutline: body.issueOutline }),
      ...(isApprovedRow && { editedAfterApproval: 1 }),
      updatedAt: now,
    })
    .where(eq(storyFoundations.id, existing.id))
    .returning();

  // If approved story was edited, mark existing characters potentially stale without destroying references
  if (isApprovedRow) {
    await db
      .update(characters)
      .set({ isStale: 1 })
      .where(eq(characters.projectId, projectId));
  }

  if (body.title && body.title.trim()) {
    await db
      .update(projects)
      .set({ title: body.title.trim(), updatedAt: now })
      .where(eq(projects.id, projectId));
  }

  const workflow = await syncTheoryWorkflowState(projectId);
  return NextResponse.json({ story: updated, workflow });
}

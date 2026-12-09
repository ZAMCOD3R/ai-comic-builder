import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { theoryInputs } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { analyzeTheoryWithAI } from "@/lib/theory/analyzer";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";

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
  };

  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, projectId));

  if (!theory || !theory.rawTheory.trim()) {
    return NextResponse.json(
      { error: "Save a non-empty theory before running analysis." },
      { status: 400 }
    );
  }

  try {
    const ai = resolveAIProvider(body.modelConfig, "fast_parse", body.qualityMode);
    const { record, parsed } = await analyzeTheoryWithAI({
      ai,
      theory: {
        id: theory.id,
        projectId: theory.projectId,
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
      modelProvider: body.modelConfig?.text?.protocol ?? "auto",
      modelId: body.modelConfig?.text?.modelId ?? "",
    });

    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ analysis: record, parsed, workflow });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Theory analysis failed";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

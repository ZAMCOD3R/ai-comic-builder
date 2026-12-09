import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { extractCharactersFromApprovedStory } from "@/lib/theory/character-intelligence";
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

  try {
    const ai = resolveAIProvider(
      body.modelConfig,
      "character_extract",
      body.qualityMode
    );
    const result = await extractCharactersFromApprovedStory({ ai, projectId });
    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ ...result, workflow });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Character extraction failed";
    if (msg === "STORY_NOT_APPROVED") {
      return NextResponse.json(
        { error: "Approve your Story Foundation before extracting characters." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}

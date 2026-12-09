import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import type { ModelConfigPayload } from "@/lib/ai/provider-factory";
import {
  composeCharacterSheetGrid,
  generateCharacterSheetAsset,
} from "@/lib/theory/character-sheets";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";
import type { CharacterSheetViewType } from "@/lib/theory/types";

const ALLOWED_SINGLE_VIEWS = new Set([
  "master_portrait",
  "full_body_front",
  "full_body_side",
  "full_body_back",
  "three_quarter",
  "face_closeup",
  "expression_sheet",
  "costume_ref",
  "action_pose",
]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; characterId: string }> }
) {
  const { id: projectId, characterId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "generate_view" | "generate_turnaround_pack" | "compose_sheet";
    viewType?: CharacterSheetViewType;
    aspectRatio?: string;
    costumeId?: string;
    modelConfig?: ModelConfigPayload;
  };

  const action = body.action || "generate_view";

  if (action === "compose_sheet") {
    try {
      const asset = await composeCharacterSheetGrid({ projectId, characterId });
      const workflow = await syncTheoryWorkflowState(projectId);
      return NextResponse.json({ asset, workflow }, { status: 201 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Composite composition failed";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }

  if (action === "generate_turnaround_pack") {
    const packViews: Array<
      Exclude<CharacterSheetViewType, "composite_sheet" | "manual_upload">
    > = [
      "master_portrait",
      "full_body_front",
      "three_quarter",
      "full_body_side",
      "full_body_back",
    ];
    const generatedAssets = [];
    const errors: Array<{ viewType: string; error: string }> = [];

    for (const vt of packViews) {
      try {
        const res = await generateCharacterSheetAsset({
          projectId,
          characterId,
          viewType: vt,
          modelConfig: body.modelConfig,
          costumeId: body.costumeId,
        });
        generatedAssets.push(res.asset);
      } catch (err) {
        errors.push({
          viewType: vt,
          error: err instanceof Error ? err.message : "Failed",
        });
      }
    }

    let compositeAsset = null;
    if (generatedAssets.length >= 2) {
      try {
        compositeAsset = await composeCharacterSheetGrid({ projectId, characterId });
      } catch {
        // Composite composition failure stays non-fatal when individual assets succeeded
      }
    }

    const workflow = await syncTheoryWorkflowState(projectId);
    if (generatedAssets.length === 0) {
      return NextResponse.json(
        { error: errors[0]?.error || "Turnaround pack generation failed", errors },
        { status: 502 }
      );
    }

    return NextResponse.json({
      assets: generatedAssets,
      compositeAsset,
      errors,
      workflow,
    });
  }

  const viewType = body.viewType || "master_portrait";
  if (!ALLOWED_SINGLE_VIEWS.has(viewType)) {
    return NextResponse.json({ error: "Invalid viewType" }, { status: 400 });
  }

  try {
    const { asset, capabilities } = await generateCharacterSheetAsset({
      projectId,
      characterId,
      viewType: viewType as Exclude<
        CharacterSheetViewType,
        "composite_sheet" | "manual_upload"
      >,
      modelConfig: body.modelConfig,
      aspectRatio: body.aspectRatio,
      costumeId: body.costumeId,
    });
    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ asset, capabilities, workflow }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Character sheet generation failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}

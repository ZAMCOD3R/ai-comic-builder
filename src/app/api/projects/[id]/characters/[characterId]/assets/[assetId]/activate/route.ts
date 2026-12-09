import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characterAssets, characters } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";

export async function POST(
  request: Request,
  {
    params,
  }: { params: Promise<{ id: string; characterId: string; assetId: string }> }
) {
  const { id: projectId, characterId, assetId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    setAsMaster?: boolean;
  };

  const [character] = await db
    .select()
    .from(characters)
    .where(
      and(eq(characters.id, characterId), eq(characters.projectId, projectId))
    );
  if (!character) {
    return NextResponse.json({ error: "Character not found" }, { status: 404 });
  }

  const [target] = await db
    .select()
    .from(characterAssets)
    .where(
      and(
        eq(characterAssets.id, assetId),
        eq(characterAssets.characterId, characterId),
        eq(characterAssets.projectId, projectId)
      )
    );
  if (!target || !target.fileUrl) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const now = new Date();
  db.transaction((tx) => {
    tx.update(characterAssets)
      .set({ isActive: 0, updatedAt: now })
      .where(
        and(
          eq(characterAssets.characterId, characterId),
          eq(characterAssets.viewType, target.viewType)
        )
      )
      .run();

    if (body.setAsMaster) {
      tx.update(characterAssets)
        .set({ isMaster: 0, updatedAt: now })
        .where(eq(characterAssets.characterId, characterId))
        .run();
    }

    tx.update(characterAssets)
      .set({
        isActive: 1,
        ...(body.setAsMaster ? { isMaster: 1 } : {}),
        updatedAt: now,
      })
      .where(eq(characterAssets.id, assetId))
      .run();

    if (body.setAsMaster) {
      let hist: string[] = [];
      try {
        hist = JSON.parse(character.referenceImageHistory || "[]");
      } catch {}
      if (!hist.includes(target.fileUrl!)) hist.push(target.fileUrl!);

      const masterChanged =
        character.approvedAssetId && character.approvedAssetId !== assetId;

      tx.update(characters)
        .set({
          referenceImage: target.fileUrl,
          referenceImageHistory: JSON.stringify(hist),
          ...(masterChanged
            ? {
                approvalStatus: "ready_for_review",
                approvedAssetId: null,
                approvedAt: null,
              }
            : {}),
        })
        .where(eq(characters.id, characterId))
        .run();
    }
  });

  const [updatedChar] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, characterId));
  const [updatedAsset] = await db
    .select()
    .from(characterAssets)
    .where(eq(characterAssets.id, assetId));

  const workflow = await syncTheoryWorkflowState(projectId);
  return NextResponse.json({
    character: updatedChar,
    asset: updatedAsset,
    workflow,
  });
}

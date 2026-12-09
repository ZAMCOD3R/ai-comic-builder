import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characterAssets, characters } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; characterId: string }> }
) {
  const { id: projectId, characterId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    assetId?: string;
    status?: "approved" | "revision_needed";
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

  if (body.status === "revision_needed") {
    const [updated] = await db
      .update(characters)
      .set({ approvalStatus: "revision_needed" })
      .where(eq(characters.id, characterId))
      .returning();
    const workflow = await syncTheoryWorkflowState(projectId);
    return NextResponse.json({ character: updated, workflow });
  }

  if (!body.assetId) {
    return NextResponse.json(
      { error: "An existing completed assetId must be selected for approval." },
      { status: 400 }
    );
  }

  const [asset] = await db
    .select()
    .from(characterAssets)
    .where(
      and(
        eq(characterAssets.id, body.assetId),
        eq(characterAssets.characterId, characterId),
        eq(characterAssets.projectId, projectId)
      )
    );

  if (!asset || asset.status !== "completed" || !asset.fileUrl) {
    return NextResponse.json(
      { error: "Cannot approve a nonexistent or incomplete character reference image." },
      { status: 400 }
    );
  }

  const now = new Date();
  db.transaction((tx) => {
    tx.update(characterAssets)
      .set({ isMaster: 0, updatedAt: now })
      .where(eq(characterAssets.characterId, characterId))
      .run();

    tx.update(characterAssets)
      .set({ isActive: 0, updatedAt: now })
      .where(
        and(
          eq(characterAssets.characterId, characterId),
          eq(characterAssets.viewType, asset.viewType)
        )
      )
      .run();

    tx.update(characterAssets)
      .set({
        isActive: 1,
        isMaster: 1,
        approvalStatus: "approved",
        updatedAt: now,
      })
      .where(eq(characterAssets.id, asset.id))
      .run();

    let hist: string[] = [];
    try {
      hist = JSON.parse(character.referenceImageHistory || "[]");
    } catch {}
    if (!hist.includes(asset.fileUrl!)) hist.push(asset.fileUrl!);

    tx.update(characters)
      .set({
        referenceImage: asset.fileUrl,
        referenceImageHistory: JSON.stringify(hist),
        approvalStatus: "approved",
        approvedAssetId: asset.id,
        approvedAt: now,
        isStale: 0,
      })
      .where(eq(characters.id, characterId))
      .run();
  });

  const [updatedChar] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, characterId));

  const workflow = await syncTheoryWorkflowState(projectId);
  return NextResponse.json({ character: updatedChar, workflow });
}

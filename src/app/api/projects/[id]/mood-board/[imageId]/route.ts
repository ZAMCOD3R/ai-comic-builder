import { db } from "@/lib/db";
import { moodBoardImages } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; imageId: string }> }
) {
  const { id: projectId, imageId } = await params;
  if (!(await assertProjectOwnership(req, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await req.json()) as Partial<{
    annotation: string;
    extractedStyle: string;
  }>;

  const updateData: Record<string, unknown> = {};
  if (body.annotation !== undefined) updateData.annotation = body.annotation;
  if (body.extractedStyle !== undefined) updateData.extractedStyle = body.extractedStyle;

  const [updated] = await db
    .update(moodBoardImages)
    .set(updateData)
    .where(
      and(
        eq(moodBoardImages.id, imageId),
        eq(moodBoardImages.projectId, projectId)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(updated);
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; imageId: string }> }
) {
  const { id: projectId, imageId } = await params;
  if (!(await assertProjectOwnership(req, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await db
    .delete(moodBoardImages)
    .where(
      and(
        eq(moodBoardImages.id, imageId),
        eq(moodBoardImages.projectId, projectId)
      )
    );
  return NextResponse.json({ ok: true });
}

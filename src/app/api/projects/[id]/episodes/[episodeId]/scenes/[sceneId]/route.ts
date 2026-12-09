import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { scenes } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string; sceneId: string }> }
) {
  const { id: projectId, episodeId, sceneId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    title: string;
    description: string;
    lighting: string;
    colorPalette: string;
    sequence: number;
  }>;

  const updateData: Record<string, unknown> = {};
  if (body.title !== undefined) {
    const trimmed = body.title.trim();
    if (!trimmed) {
      return NextResponse.json({ error: "Scene title cannot be empty" }, { status: 400 });
    }
    updateData.title = trimmed;
  }
  if (body.description !== undefined) updateData.description = body.description;
  if (body.lighting !== undefined) updateData.lighting = body.lighting;
  if (body.colorPalette !== undefined) updateData.colorPalette = body.colorPalette;
  if (typeof body.sequence === "number") updateData.sequence = body.sequence;

  const [updated] = await db
    .update(scenes)
    .set(updateData)
    .where(
      and(
        eq(scenes.id, sceneId),
        eq(scenes.episodeId, episodeId),
        eq(scenes.projectId, projectId)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Scene not found" }, { status: 404 });
  }
  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string; sceneId: string }> }
) {
  const { id: projectId, episodeId, sceneId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await db
    .delete(scenes)
    .where(
      and(
        eq(scenes.id, sceneId),
        eq(scenes.episodeId, episodeId),
        eq(scenes.projectId, projectId)
      )
    );
  return NextResponse.json({ ok: true });
}

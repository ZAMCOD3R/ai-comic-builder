import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes, scenes } from "@/lib/db/schema";
import { and, asc, eq, max } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

async function assertEpisodeInProject(projectId: string, episodeId: string) {
  const [ep] = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId)));
  return !!ep;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> }
) {
  const { id: projectId, episodeId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertEpisodeInProject(projectId, episodeId))) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  const rows = await db
    .select()
    .from(scenes)
    .where(and(eq(scenes.projectId, projectId), eq(scenes.episodeId, episodeId)))
    .orderBy(asc(scenes.sequence));

  return NextResponse.json(rows);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> }
) {
  const { id: projectId, episodeId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertEpisodeInProject(projectId, episodeId))) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    title?: string;
    description?: string;
    lighting?: string;
    colorPalette?: string;
  };
  const title = (body.title || "").trim();
  if (!title) {
    return NextResponse.json({ error: "Scene title is required" }, { status: 400 });
  }

  const [agg] = await db
    .select({ maxSeq: max(scenes.sequence) })
    .from(scenes)
    .where(and(eq(scenes.projectId, projectId), eq(scenes.episodeId, episodeId)));

  const nextSeq = (agg?.maxSeq ?? 0) + 1;
  const [created] = await db
    .insert(scenes)
    .values({
      id: genId(),
      projectId,
      episodeId,
      title,
      description: (body.description || "").trim(),
      lighting: (body.lighting || "").trim(),
      colorPalette: (body.colorPalette || "").trim(),
      sequence: nextSeq,
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> }
) {
  const { id: projectId, episodeId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertEpisodeInProject(projectId, episodeId))) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  const body = (await request.json()) as { orderedIds?: string[] };
  if (!Array.isArray(body.orderedIds)) {
    return NextResponse.json({ error: "orderedIds array required" }, { status: 400 });
  }

  for (let i = 0; i < body.orderedIds.length; i++) {
    await db
      .update(scenes)
      .set({ sequence: i + 1 })
      .where(
        and(
          eq(scenes.id, body.orderedIds[i]),
          eq(scenes.episodeId, episodeId),
          eq(scenes.projectId, projectId)
        )
      );
  }

  const rows = await db
    .select()
    .from(scenes)
    .where(and(eq(scenes.projectId, projectId), eq(scenes.episodeId, episodeId)))
    .orderBy(asc(scenes.sequence));

  return NextResponse.json(rows);
}

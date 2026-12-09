import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters, episodeCharacters, episodes } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

async function assertEpisodeInProject(projectId: string, episodeId: string) {
  const [ep] = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId)));
  return !!ep;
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

  const body = (await request.json()) as { characterId?: string };
  if (!body.characterId) {
    return NextResponse.json({ error: "characterId is required" }, { status: 400 });
  }

  const [char] = await db
    .select()
    .from(characters)
    .where(and(eq(characters.id, body.characterId), eq(characters.projectId, projectId)));
  if (!char) {
    return NextResponse.json({ error: "Character not found" }, { status: 404 });
  }

  const [existing] = await db
    .select()
    .from(episodeCharacters)
    .where(
      and(
        eq(episodeCharacters.episodeId, episodeId),
        eq(episodeCharacters.characterId, body.characterId)
      )
    );

  if (!existing) {
    await db.insert(episodeCharacters).values({
      id: genId(),
      episodeId,
      characterId: body.characterId,
    });
  }

  return NextResponse.json({ ok: true, character: char }, { status: existing ? 200 : 201 });
}

export async function DELETE(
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

  const url = new URL(request.url);
  let characterId = url.searchParams.get("characterId");
  if (!characterId) {
    try {
      const body = (await request.json()) as { characterId?: string };
      characterId = body.characterId ?? null;
    } catch {}
  }

  if (!characterId) {
    return NextResponse.json({ error: "characterId is required" }, { status: 400 });
  }

  await db
    .delete(episodeCharacters)
    .where(
      and(
        eq(episodeCharacters.episodeId, episodeId),
        eq(episodeCharacters.characterId, characterId)
      )
    );

  return NextResponse.json({ ok: true });
}

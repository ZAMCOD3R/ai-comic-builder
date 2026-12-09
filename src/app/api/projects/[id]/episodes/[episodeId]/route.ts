import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  projects,
  episodes,
  shots,
  characters,
  dialogues,
  storyboardVersions,
  episodeCharacters,
  scenes,
} from "@/lib/db/schema";
import { eq, asc, and, desc, inArray } from "drizzle-orm";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { markDownstreamStale } from "@/lib/staleness";

async function resolveProjectAndEpisode(
  projectId: string,
  episodeId: string,
  userId: string
) {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));

  if (!project) return { project: null, episode: null };

  const [episode] = await db
    .select()
    .from(episodes)
    .where(
      and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId))
    );

  return { project, episode: episode ?? null };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> }
) {
  const { id, episodeId } = await params;
  const userId = getUserIdFromRequest(request);
  const { project, episode } = await resolveProjectAndEpisode(
    id,
    episodeId,
    userId
  );

  if (!project || !episode) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const versionId = url.searchParams.get("versionId") ?? undefined;

  // Fetch versions for this episode
  const allVersions = await db
    .select()
    .from(storyboardVersions)
    .where(
      and(
        eq(storyboardVersions.projectId, id),
        eq(storyboardVersions.episodeId, episodeId)
      )
    )
    .orderBy(desc(storyboardVersions.versionNum));

  const resolvedVersionId = versionId ?? allVersions[0]?.id;

  // Fetch characters linked to this episode via episode_characters table
  const linkedCharIds = await db
    .select({ characterId: episodeCharacters.characterId })
    .from(episodeCharacters)
    .where(eq(episodeCharacters.episodeId, episodeId));

  let epCharacters: typeof characters.$inferSelect[] = [];
  if (linkedCharIds.length > 0) {
    epCharacters = await db
      .select()
      .from(characters)
      .where(inArray(characters.id, linkedCharIds.map((r) => r.characterId)));
  }
  // No links = no characters for this episode (user needs to run character extraction)

  // Fetch shots for this episode + version
  const episodeShots = resolvedVersionId
    ? await db
        .select()
        .from(shots)
        .where(
          and(
            eq(shots.projectId, id),
            eq(shots.episodeId, episodeId),
            eq(shots.versionId, resolvedVersionId)
          )
        )
        .orderBy(asc(shots.sequence))
    : [];

  // Bulk-load ALL shot assets (all versions, not just active) so the UI
  // can render version history arrows and switch between historical fileUrls.
  const { shotAssets } = await import("@/lib/db/schema");
  const { desc: descOrder } = await import("drizzle-orm");
  const assetRows = episodeShots.length
    ? await db
        .select()
        .from(shotAssets)
        .where(inArray(shotAssets.shotId, episodeShots.map((s) => s.id)))
        .orderBy(shotAssets.type, shotAssets.sequenceInType, descOrder(shotAssets.assetVersion))
    : [];
  const assetsByShot = new Map<string, typeof assetRows>();
  for (const row of assetRows) {
    if (!assetsByShot.has(row.shotId)) assetsByShot.set(row.shotId, []);
    assetsByShot.get(row.shotId)!.push(row);
  }

  // Bulk-load dialogues for all shots in a single query (eliminates N+1 per shot)
  const dialogueRows = episodeShots.length
    ? await db
        .select({
          id: dialogues.id,
          shotId: dialogues.shotId,
          text: dialogues.text,
          characterId: dialogues.characterId,
          characterName: characters.name,
          sequence: dialogues.sequence,
        })
        .from(dialogues)
        .innerJoin(characters, eq(dialogues.characterId, characters.id))
        .where(inArray(dialogues.shotId, episodeShots.map((s) => s.id)))
        .orderBy(asc(dialogues.sequence))
    : [];
  const dialoguesByShot = new Map<
    string,
    Array<{ id: string; text: string; characterId: string; characterName: string; sequence: number }>
  >();
  for (const d of dialogueRows) {
    if (!dialoguesByShot.has(d.shotId)) dialoguesByShot.set(d.shotId, []);
    dialoguesByShot.get(d.shotId)!.push({
      id: d.id,
      text: d.text,
      characterId: d.characterId,
      characterName: d.characterName,
      sequence: d.sequence,
    });
  }

  // Enrich each shot with its dialogues + asset rows
  const enrichedShots = episodeShots.map((shot) => {
    const shotDialogues = dialoguesByShot.get(shot.id) ?? [];
    const assets = (assetsByShot.get(shot.id) ?? []).map((a) => ({
      id: a.id,
      shotId: a.shotId,
      type: a.type,
      sequenceInType: a.sequenceInType,
      assetVersion: a.assetVersion,
      isActive: a.isActive,
      prompt: a.prompt,
      fileUrl: a.fileUrl,
      status: a.status,
      characters: a.characters ? JSON.parse(a.characters) : null,
      modelProvider: a.modelProvider,
      modelId: a.modelId,
      meta: a.meta ? JSON.parse(a.meta) : null,
    }));
    return { ...shot, dialogues: shotDialogues, assets };
  });

  const episodeScenes = await db
    .select()
    .from(scenes)
    .where(and(eq(scenes.projectId, id), eq(scenes.episodeId, episodeId)))
    .orderBy(asc(scenes.sequence));

  return NextResponse.json({
    ...episode,
    id: project.id,
    episodeId: episode.id,
    title: project.title,
    idea: episode.idea,
    script: episode.script,
    status: episode.status,
    finalVideoUrl: episode.finalVideoUrl,
    generationMode: episode.generationMode,
    characters: epCharacters,
    scenes: episodeScenes,
    shots: enrichedShots,
    versions: allVersions.map((v) => ({
      id: v.id,
      label: v.label,
      versionNum: v.versionNum,
      createdAt:
        v.createdAt instanceof Date
          ? Math.floor(v.createdAt.getTime() / 1000)
          : v.createdAt,
    })),
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> }
) {
  const { id, episodeId } = await params;
  const userId = getUserIdFromRequest(request);
  const { project, episode } = await resolveProjectAndEpisode(
    id,
    episodeId,
    userId
  );

  if (!project || !episode) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    title: string;
    description: string;
    keywords: string;
    idea: string;
    script: string;
    outline: string;
    status: "draft" | "processing" | "completed";
    generationMode: "keyframe" | "reference";
    colorPalette: string;
    bgmUrl: string;
    targetDuration: number;
  }>;

  const { title, description, keywords, idea, script, outline, status, generationMode, colorPalette, bgmUrl, targetDuration } = body;

  const [updated] = await db
    .update(episodes)
    .set({
      ...(title !== undefined && { title }),
      ...(description !== undefined && { description }),
      ...(keywords !== undefined && { keywords }),
      ...(idea !== undefined && { idea }),
      ...(script !== undefined && { script }),
      ...(outline !== undefined && { outline }),
      ...(status !== undefined && { status }),
      ...(generationMode !== undefined && { generationMode }),
      ...(colorPalette !== undefined && { colorPalette }),
      ...(bgmUrl !== undefined && { bgmUrl }),
      ...(targetDuration !== undefined && { targetDuration }),
      updatedAt: new Date(),
    })
    .where(eq(episodes.id, episodeId))
    .returning();

  if (script !== undefined) {
    await markDownstreamStale("episode", episodeId);
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> }
) {
  const { id, episodeId } = await params;
  const userId = getUserIdFromRequest(request);
  const { project, episode } = await resolveProjectAndEpisode(
    id,
    episodeId,
    userId
  );

  if (!project || !episode) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Refuse to delete the last episode
  const allEpisodes = await db
    .select()
    .from(episodes)
    .where(eq(episodes.projectId, id));

  if (allEpisodes.length <= 1) {
    return NextResponse.json(
      { error: "Cannot delete the last episode" },
      { status: 400 }
    );
  }

  await db.delete(episodes).where(eq(episodes.id, episodeId));
  return new NextResponse(null, { status: 204 });
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  shots,
  dialogues,
  characters,
  episodes,
  storyboardVersions,
  scenes,
} from "@/lib/db/schema";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const episodeId = searchParams.get("episodeId");
  const versionId = searchParams.get("versionId");

  const conditions = [eq(shots.projectId, projectId)];
  if (episodeId) conditions.push(eq(shots.episodeId, episodeId));
  if (versionId) conditions.push(eq(shots.versionId, versionId));

  const projectShots = await db
    .select()
    .from(shots)
    .where(conditions.length === 1 ? conditions[0] : and(...conditions))
    .orderBy(asc(shots.sequence));

  // Bulk-load dialogues in a single query instead of N+1 per shot
  const dialogueRows = projectShots.length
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
        .where(inArray(dialogues.shotId, projectShots.map((s) => s.id)))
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

  const enriched = projectShots.map((shot) => ({
    ...shot,
    dialogues: dialoguesByShot.get(shot.id) ?? [],
  }));

  return NextResponse.json(enriched);
}

/**
 * POST /api/projects/[id]/shots
 * Manually create a storyboard shot inside an episode/version (creating a
 * baseline version if none exists yet so the shot is immediately visible).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as Partial<{
    episodeId: string | null;
    versionId: string | null;
    sceneId: string | null;
    prompt: string;
    motionScript: string | null;
    videoScript: string | null;
    videoPrompt: string | null;
    cameraDirection: string;
    duration: number;
    sequence: number;
    transitionIn: string;
    transitionOut: string;
    compositionGuide: string;
    focalPoint: string;
    depthOfField: string;
    soundDesign: string;
    musicCue: string;
  }>;

  const episodeId = body.episodeId ?? null;
  if (episodeId) {
    const [ep] = await db
      .select({ id: episodes.id })
      .from(episodes)
      .where(and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId)));
    if (!ep) {
      return NextResponse.json({ error: "Episode not found" }, { status: 404 });
    }
  }

  let resolvedVersionId = body.versionId ?? null;
  if (resolvedVersionId) {
    const [ver] = await db
      .select({ id: storyboardVersions.id })
      .from(storyboardVersions)
      .where(
        and(
          eq(storyboardVersions.id, resolvedVersionId),
          eq(storyboardVersions.projectId, projectId)
        )
      );
    if (!ver) {
      return NextResponse.json({ error: "Storyboard version not found" }, { status: 404 });
    }
  } else {
    const verWhere = episodeId
      ? and(eq(storyboardVersions.projectId, projectId), eq(storyboardVersions.episodeId, episodeId))
      : eq(storyboardVersions.projectId, projectId);
    const [latest] = await db
      .select()
      .from(storyboardVersions)
      .where(verWhere)
      .orderBy(desc(storyboardVersions.versionNum))
      .limit(1);

    if (latest) {
      resolvedVersionId = latest.id;
    } else {
      const today = new Date();
      const dateStr =
        today.getUTCFullYear().toString() +
        String(today.getUTCMonth() + 1).padStart(2, "0") +
        String(today.getUTCDate()).padStart(2, "0");
      resolvedVersionId = genId();
      await db.insert(storyboardVersions).values({
        id: resolvedVersionId,
        projectId,
        episodeId,
        label: `${dateStr}-V1`,
        versionNum: 1,
        createdAt: today,
      });
    }
  }

  if (body.sceneId) {
    const [sc] = await db
      .select({ id: scenes.id })
      .from(scenes)
      .where(and(eq(scenes.id, body.sceneId), eq(scenes.projectId, projectId)));
    if (!sc) {
      return NextResponse.json({ error: "Scene not found" }, { status: 404 });
    }
  }

  const rawDuration = body.duration;
  const duration =
    typeof rawDuration === "number" && Number.isFinite(rawDuration)
      ? Math.min(30, Math.max(1, Math.round(rawDuration)))
      : 5;

  const seqScope = [eq(shots.projectId, projectId)];
  if (resolvedVersionId) seqScope.push(eq(shots.versionId, resolvedVersionId));
  if (episodeId) seqScope.push(eq(shots.episodeId, episodeId));
  const [maxSeqRow] = await db
    .select({ maxSeq: shots.sequence })
    .from(shots)
    .where(and(...seqScope))
    .orderBy(desc(shots.sequence))
    .limit(1);

  const sequence =
    typeof body.sequence === "number" && Number.isFinite(body.sequence) && body.sequence >= 1
      ? Math.round(body.sequence)
      : (maxSeqRow?.maxSeq ?? 0) + 1;

  const shotId = genId();
  const [created] = await db
    .insert(shots)
    .values({
      id: shotId,
      projectId,
      episodeId,
      versionId: resolvedVersionId,
      sceneId: body.sceneId ?? null,
      sequence,
      prompt: (body.prompt ?? "").trim(),
      motionScript: body.motionScript ?? null,
      videoScript: body.videoScript ?? null,
      videoPrompt: body.videoPrompt ?? null,
      cameraDirection: body.cameraDirection || "static",
      duration,
      transitionIn: body.transitionIn || "cut",
      transitionOut: body.transitionOut || "cut",
      compositionGuide: body.compositionGuide || "",
      focalPoint: body.focalPoint || "",
      depthOfField: body.depthOfField || "medium",
      soundDesign: body.soundDesign || "",
      musicCue: body.musicCue || "",
    })
    .returning();

  return NextResponse.json({ ...created, dialogues: [], assets: [] }, { status: 201 });
}

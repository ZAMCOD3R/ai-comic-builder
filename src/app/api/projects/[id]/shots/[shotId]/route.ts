import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { shots, scenes, dialogues, characters } from "@/lib/db/schema";
import { and, eq, asc, inArray } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

async function assertShotInProject(shotId: string, projectId: string) {
  const [row] = await db
    .select({ id: shots.id })
    .from(shots)
    .where(and(eq(shots.id, shotId), eq(shots.projectId, projectId)));
  return !!row;
}

/**
 * PATCH /api/projects/[id]/shots/[shotId]
 * Updates metadata fields on the shots table and optionally replaces dialogues.
 * Image/video assets live in the shot_assets table and must be patched via
 * /shots/[shotId]/assets.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; shotId: string }> }
) {
  const { id: projectId, shotId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertShotInProject(shotId, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    prompt: string;
    duration: number;
    sequence: number;
    sceneId: string | null;
    motionScript: string | null;
    videoScript: string | null;
    videoPrompt: string | null;
    cameraDirection: string;
    transitionIn: string;
    transitionOut: string;
    compositionGuide: string;
    focalPoint: string;
    depthOfField: string;
    soundDesign: string;
    musicCue: string;
    costumeOverrides: string;
    dialogues: Array<{ characterId: string; text: string }>;
  }>;

  if ("duration" in body) {
    if (
      typeof body.duration !== "number" ||
      !Number.isFinite(body.duration) ||
      body.duration < 1 ||
      body.duration > 60
    ) {
      return NextResponse.json(
        { error: "Duration must be between 1 and 60 seconds" },
        { status: 400 }
      );
    }
  }

  if ("sequence" in body) {
    if (
      typeof body.sequence !== "number" ||
      !Number.isFinite(body.sequence) ||
      body.sequence < 1
    ) {
      return NextResponse.json(
        { error: "Sequence must be a positive integer" },
        { status: 400 }
      );
    }
  }

  if ("sceneId" in body && body.sceneId !== null && body.sceneId !== undefined && body.sceneId !== "") {
    const [sc] = await db
      .select({ id: scenes.id })
      .from(scenes)
      .where(and(eq(scenes.id, body.sceneId), eq(scenes.projectId, projectId)));
    if (!sc) {
      return NextResponse.json({ error: "Scene not found" }, { status: 404 });
    }
  }

  const allowed: Record<string, unknown> = {};
  const ALLOWED_KEYS = [
    "prompt",
    "duration",
    "sequence",
    "sceneId",
    "motionScript",
    "videoScript",
    "videoPrompt",
    "cameraDirection",
    "transitionIn",
    "transitionOut",
    "compositionGuide",
    "focalPoint",
    "depthOfField",
    "soundDesign",
    "musicCue",
    "costumeOverrides",
  ] as const;
  for (const key of ALLOWED_KEYS) {
    if (key in body) {
      if (key === "duration" && typeof body.duration === "number") {
        allowed[key] = Math.round(body.duration);
      } else if (key === "sequence" && typeof body.sequence === "number") {
        allowed[key] = Math.round(body.sequence);
      } else if (key === "sceneId") {
        allowed[key] = body.sceneId || null;
      } else {
        allowed[key] = (body as Record<string, unknown>)[key];
      }
    }
  }

  if ("dialogues" in body && Array.isArray(body.dialogues)) {
    const validItems = body.dialogues.filter(
      (d) => typeof d?.characterId === "string" && d.characterId.trim() !== ""
    );
    const charIds = [...new Set(validItems.map((d) => d.characterId))];
    if (charIds.length > 0) {
      const foundChars = await db
        .select({ id: characters.id })
        .from(characters)
        .where(and(eq(characters.projectId, projectId), inArray(characters.id, charIds)));
      if (foundChars.length !== charIds.length) {
        return NextResponse.json(
          { error: "One or more dialogue characters do not belong to this project" },
          { status: 400 }
        );
      }
    }

    await db.delete(dialogues).where(eq(dialogues.shotId, shotId));
    for (let i = 0; i < validItems.length; i++) {
      const d = validItems[i];
      if (!d.text?.trim()) continue;
      await db.insert(dialogues).values({
        id: genId(),
        shotId,
        characterId: d.characterId,
        text: d.text.trim(),
        sequence: i,
      });
    }
  }

  let updated: typeof shots.$inferSelect;
  if (Object.keys(allowed).length === 0) {
    const [row] = await db.select().from(shots).where(eq(shots.id, shotId));
    updated = row;
  } else {
    const [row] = await db
      .update(shots)
      .set(allowed)
      .where(eq(shots.id, shotId))
      .returning();
    updated = row;
  }

  if ("dialogues" in body) {
    const shotDialogues = await db
      .select({
        id: dialogues.id,
        text: dialogues.text,
        characterId: dialogues.characterId,
        characterName: characters.name,
        sequence: dialogues.sequence,
      })
      .from(dialogues)
      .innerJoin(characters, eq(dialogues.characterId, characters.id))
      .where(eq(dialogues.shotId, shotId))
      .orderBy(asc(dialogues.sequence));
    return NextResponse.json({ ...updated, dialogues: shotDialogues });
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; shotId: string }> }
) {
  const { id: projectId, shotId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertShotInProject(shotId, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await db.delete(shots).where(eq(shots.id, shotId));
  return new NextResponse(null, { status: 204 });
}

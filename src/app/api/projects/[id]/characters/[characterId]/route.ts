import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { isSafeUploadPath } from "@/lib/upload-validation";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; characterId: string }> }
) {
  const { id: projectId, characterId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Ensure character belongs to this project
  const [existing] = await db
    .select()
    .from(characters)
    .where(and(eq(characters.id, characterId), eq(characters.projectId, projectId)));
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    name: string;
    description: string;
    visualHint: string;
    scope: string;
    episodeId: string | null;
    referenceImage: string;
    heightCm: number;
    bodyType: string;
    performanceStyle: string;
    role: string;
    universeName: string;
    faction: string;
    aliases: string[];
    bible: Record<string, unknown>;
    visualProfile: Record<string, unknown>;
  }>;

  // When promoting to main, auto-clear episodeId
  const updateData: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const trimmed = body.name.trim();
    if (!trimmed) {
      return NextResponse.json({ error: "Character name cannot be empty" }, { status: 400 });
    }
    updateData.name = trimmed;
  }
  if (body.description !== undefined) updateData.description = body.description;
  if (body.visualHint !== undefined) updateData.visualHint = body.visualHint;
  if (body.heightCm !== undefined) {
    updateData.heightCm = typeof body.heightCm === "number" && body.heightCm >= 0 ? body.heightCm : 0;
  }
  if (body.bodyType !== undefined) updateData.bodyType = body.bodyType || "average";
  if (body.performanceStyle !== undefined) updateData.performanceStyle = body.performanceStyle;
  if (body.role !== undefined) updateData.role = body.role;
  if (body.universeName !== undefined) updateData.universeName = body.universeName;
  if (body.faction !== undefined) updateData.faction = body.faction;
  if (body.aliases !== undefined) updateData.aliases = JSON.stringify(body.aliases);
  if (body.bible !== undefined) {
    updateData.bibleJson = JSON.stringify(body.bible);
    updateData.bibleVersion = (existing.bibleVersion || 1) + 1;
    updateData.isStale = 0;
  }
  if (body.visualProfile !== undefined) {
    const prevVisual = existing.visualProfileJson || "{}";
    const nextVisual = JSON.stringify(body.visualProfile);
    updateData.visualProfileJson = nextVisual;
    // Only mark revision_needed if visual identity meaningfully changed on an approved character
    if (nextVisual !== prevVisual && existing.approvalStatus === "approved") {
      updateData.approvalStatus = "revision_needed";
    }
  }
  if (body.referenceImage !== undefined) {
    let history: string[] = [];
    try {
      history = JSON.parse(existing.referenceImageHistory || "[]");
    } catch {}
    if (!history.includes(body.referenceImage) && !isSafeUploadPath(body.referenceImage)) {
      return NextResponse.json({ error: "Invalid reference image path" }, { status: 400 });
    }
    updateData.referenceImage = body.referenceImage;
  }
  if (body.scope !== undefined) {
    updateData.scope = body.scope === "guest" ? "guest" : "main";
    if (updateData.scope === "main") {
      updateData.episodeId = null;
    }
  }
  if (body.episodeId !== undefined && updateData.scope !== "main" && body.scope !== "main") {
    updateData.episodeId = body.episodeId;
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json(existing);
  }

  const [updated] = await db
    .update(characters)
    .set(updateData)
    .where(and(eq(characters.id, characterId), eq(characters.projectId, projectId)))
    .returning();

  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; characterId: string }> }
) {
  const { id: projectId, characterId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await db
    .delete(characters)
    .where(and(eq(characters.id, characterId), eq(characters.projectId, projectId)));
  return new NextResponse(null, { status: 204 });
}

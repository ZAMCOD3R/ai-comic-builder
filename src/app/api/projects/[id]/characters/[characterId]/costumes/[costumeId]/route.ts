import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterCostumes, characters } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

async function assertCharacterInProject(characterId: string, projectId: string) {
  const [row] = await db
    .select({ id: characters.id })
    .from(characters)
    .where(and(eq(characters.id, characterId), eq(characters.projectId, projectId)));
  return !!row;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; characterId: string; costumeId: string }> }
) {
  const { id: projectId, characterId, costumeId } = await params;
  if (!(await assertProjectOwnership(req, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertCharacterInProject(characterId, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await req.json()) as Partial<{
    name: string;
    description: string;
    referenceImage: string | null;
  }>;

  const updateData: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const trimmed = body.name.trim();
    if (!trimmed) {
      return NextResponse.json({ error: "Costume name cannot be empty" }, { status: 400 });
    }
    updateData.name = trimmed;
  }
  if (body.description !== undefined) updateData.description = body.description;
  if (body.referenceImage !== undefined) updateData.referenceImage = body.referenceImage;

  const [updated] = await db
    .update(characterCostumes)
    .set(updateData)
    .where(
      and(
        eq(characterCostumes.id, costumeId),
        eq(characterCostumes.characterId, characterId)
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
  { params }: { params: Promise<{ id: string; characterId: string; costumeId: string }> }
) {
  const { id: projectId, characterId, costumeId } = await params;
  if (!(await assertProjectOwnership(req, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await assertCharacterInProject(characterId, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await db
    .delete(characterCostumes)
    .where(
      and(
        eq(characterCostumes.id, costumeId),
        eq(characterCostumes.characterId, characterId)
      )
    );
  return NextResponse.json({ ok: true });
}

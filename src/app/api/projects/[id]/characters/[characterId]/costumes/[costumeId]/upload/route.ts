import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterCostumes, characters } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { validateImageUpload } from "@/lib/upload-validation";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; characterId: string; costumeId: string }> }
) {
  const { id: projectId, characterId, costumeId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [character] = await db
    .select({ id: characters.id })
    .from(characters)
    .where(and(eq(characters.id, characterId), eq(characters.projectId, projectId)));
  if (!character) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [costume] = await db
    .select()
    .from(characterCostumes)
    .where(and(eq(characterCostumes.id, costumeId), eq(characterCostumes.characterId, characterId)));
  if (!costume) {
    return NextResponse.json({ error: "Costume not found" }, { status: 404 });
  }

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  if (!file) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const validation = validateImageUpload(file);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const dir = path.join(uploadDir, "costumes");
  fs.mkdirSync(dir, { recursive: true });
  const filepath = path.join(dir, `${genId()}.${validation.ext}`);
  fs.writeFileSync(filepath, buffer);

  const [updated] = await db
    .update(characterCostumes)
    .set({ referenceImage: filepath })
    .where(eq(characterCostumes.id, costumeId))
    .returning();

  return NextResponse.json(updated);
}

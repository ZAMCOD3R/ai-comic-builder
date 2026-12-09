import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterAssets, characters } from "@/lib/db/schema";
import { and, desc, eq } from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { validateImageUpload } from "@/lib/upload-validation";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; characterId: string }> }
) {
  const { id: projectId, characterId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [character] = await db
    .select()
    .from(characters)
    .where(and(eq(characters.id, characterId), eq(characters.projectId, projectId)));
  if (!character) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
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
  const filename = `${genId()}.${validation.ext}`;
  const dir = path.resolve(uploadDir, "characters");
  fs.mkdirSync(dir, { recursive: true });
  const absPath = path.join(dir, filename);
  fs.writeFileSync(absPath, buffer);
  const filepath = path.relative(process.cwd(), absPath).replace(/\\/g, "/");

  // Track versioned manual upload in character_assets without deleting/altering prior approved refs
  const existingUploads = await db
    .select({ assetVersion: characterAssets.assetVersion })
    .from(characterAssets)
    .where(
      and(
        eq(characterAssets.characterId, characterId),
        eq(characterAssets.viewType, "manual_upload")
      )
    )
    .orderBy(desc(characterAssets.assetVersion))
    .limit(1);

  const nextVersion = (existingUploads[0]?.assetVersion ?? 0) + 1;
  const now = new Date();
  const uploadedAssetId = genId();

  await db
    .update(characterAssets)
    .set({ isActive: 0, updatedAt: now })
    .where(
      and(
        eq(characterAssets.characterId, characterId),
        eq(characterAssets.viewType, "manual_upload")
      )
    );

  await db.insert(characterAssets).values({
    id: uploadedAssetId,
    characterId,
    projectId,
    viewType: "manual_upload",
    assetVersion: nextVersion,
    isActive: 1,
    isMaster: character.approvedAssetId ? 0 : 1,
    approvalStatus: "draft",
    status: "completed",
    prompt: `Manual user upload (${file.name})`,
    fileUrl: filepath,
    sourceType: "uploaded",
    createdAt: now,
    updatedAt: now,
  });

  // Append to legacy history; only replace referenceImage automatically if no approved master exists yet
  let history: string[] = [];
  try {
    history = JSON.parse(character.referenceImageHistory || "[]");
  } catch {}
  if (character.referenceImage && !history.includes(character.referenceImage)) {
    history.push(character.referenceImage);
  }
  if (!history.includes(filepath)) {
    history.push(filepath);
  }

  const [updated] = await db
    .update(characters)
    .set({
      ...(character.approvedAssetId ? {} : { referenceImage: filepath }),
      referenceImageHistory: JSON.stringify(history),
      ...(character.approvalStatus === "not_started" || character.approvalStatus === "draft"
        ? { approvalStatus: "ready_for_review" }
        : {}),
    })
    .where(eq(characters.id, characterId))
    .returning();

  const workflow = await syncTheoryWorkflowState(projectId);
  return NextResponse.json({ ...updated, uploadedAssetId, workflow });
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { moodBoardImages } from "@/lib/db/schema";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { validateImageUpload } from "@/lib/upload-validation";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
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

  const annotation = ((formData.get("annotation") as string | null) || "").trim();
  const extractedStyle = ((formData.get("extractedStyle") as string | null) || "").trim();

  const buffer = Buffer.from(await file.arrayBuffer());
  const dir = path.join(uploadDir, "mood-board");
  fs.mkdirSync(dir, { recursive: true });
  const filepath = path.join(dir, `${genId()}.${validation.ext}`);
  fs.writeFileSync(filepath, buffer);

  const [created] = await db
    .insert(moodBoardImages)
    .values({
      id: genId(),
      projectId,
      imageUrl: filepath,
      annotation,
      extractedStyle,
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}

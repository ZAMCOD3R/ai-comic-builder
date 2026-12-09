import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { shots } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { validateImageUpload } from "@/lib/upload-validation";
import {
  getActiveAsset,
  insertAssetVersion,
  type ShotAssetType,
} from "@/lib/shot-asset-utils";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";

const ALLOWED_FIELDS = ["firstFrame", "lastFrame", "sceneRefFrame", "reference_image"] as const;
type AllowedField = (typeof ALLOWED_FIELDS)[number];

const FIELD_TO_ASSET_TYPE: Record<
  Exclude<AllowedField, "reference_image">,
  ShotAssetType
> = {
  firstFrame: "first_frame",
  lastFrame: "last_frame",
  sceneRefFrame: "reference",
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; shotId: string }> }
) {
  const { id: projectId, shotId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const [shotRow] = await db
    .select({ id: shots.id })
    .from(shots)
    .where(and(eq(shots.id, shotId), eq(shots.projectId, projectId)));
  if (!shotRow) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const field = formData.get("field") as string | null;

  if (!file || !field) {
    return NextResponse.json({ error: "Missing file or field" }, { status: 400 });
  }
  if (!(ALLOWED_FIELDS as readonly string[]).includes(field)) {
    return NextResponse.json({ error: "Invalid field" }, { status: 400 });
  }

  const validation = validateImageUpload(file);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());

  const filename = `${genId()}.${validation.ext}`;
  const dir = path.join(uploadDir, "frames");
  fs.mkdirSync(dir, { recursive: true });
  const filepath = path.join(dir, filename).replace(/\\/g, "/");
  fs.writeFileSync(filepath, buffer);

  // For reference_image uploads, just return the file path without updating a DB row
  if (field === "reference_image") {
    return NextResponse.json({ url: filepath });
  }

  const assetType = FIELD_TO_ASSET_TYPE[field as Exclude<AllowedField, "reference_image">];
  const existing = await getActiveAsset(shotId, assetType, 0);
  const asset = await insertAssetVersion({
    shotId,
    type: assetType,
    sequenceInType: 0,
    prompt: existing?.prompt ?? "",
    fileUrl: filepath,
    status: "completed",
  });

  return NextResponse.json({ url: filepath, asset, shotId });
}

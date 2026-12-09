import { db } from "@/lib/db";
import { moodBoardImages } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!(await assertProjectOwnership(req, id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const images = await db
    .select()
    .from(moodBoardImages)
    .where(eq(moodBoardImages.projectId, id));
  return NextResponse.json(images);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!(await assertProjectOwnership(req, id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await req.json()) as {
    imageUrl?: string;
    annotation?: string;
    extractedStyle?: string;
  };
  const imageUrl = (body.imageUrl || "").trim();
  if (!imageUrl) {
    return NextResponse.json({ error: "imageUrl is required" }, { status: 400 });
  }
  const [inserted] = await db
    .insert(moodBoardImages)
    .values({
      id: genId(),
      projectId: id,
      imageUrl,
      annotation: (body.annotation || "").trim(),
      extractedStyle: (body.extractedStyle || "").trim(),
    })
    .returning();
  return NextResponse.json(inserted, { status: 201 });
}

import path from "node:path";
import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import {
  resolveImageCapabilitiesMeta,
  resolveImageProvider,
  type ModelConfigPayload,
} from "@/lib/ai/provider-factory";
import { generateStorybookArtwork } from "@/lib/storybook/artwork";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; blockId: string }> }
) {
  const { id: projectId, blockId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    bookId?: string;
    panelOrder?: number;
    modelConfig?: ModelConfigPayload;
  };
  if (!body.bookId) return NextResponse.json({ error: "bookId is required" }, { status: 400 });
  try {
    const outputDir = path.resolve(
      process.env.UPLOAD_DIR || "./uploads",
      "projects",
      projectId,
      "storybooks",
      body.bookId,
      "artwork"
    );
    const meta = resolveImageCapabilitiesMeta(body.modelConfig);
    const result = await generateStorybookArtwork({
      ai: resolveImageProvider(body.modelConfig, outputDir, "image_generation"),
      projectId,
      bookId: body.bookId,
      blockId,
      panelOrder: body.panelOrder,
      modelProvider: meta.protocol,
      modelId: meta.modelId,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Artwork generation failed" },
      { status: 422 }
    );
  }
}

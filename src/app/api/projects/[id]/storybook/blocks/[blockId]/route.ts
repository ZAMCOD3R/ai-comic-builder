import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { storybookBlocks } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import { validateImageUpload } from "@/lib/upload-validation";
import type {
  StorybookDialogueLine,
  StorybookPanelSlot,
  StorybookVersionEntry,
} from "@/lib/storybook/types";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

async function findBlock(projectId: string, blockId: string) {
  const [block] = await db
    .select()
    .from(storybookBlocks)
    .where(
      and(eq(storybookBlocks.id, blockId), eq(storybookBlocks.projectId, projectId))
    );
  return block;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; blockId: string }> }
) {
  const { id: projectId, blockId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const block = await findBlock(projectId, blockId);
  if (!block) return NextResponse.json({ error: "Block not found" }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Partial<{
    title: string;
    textContent: string;
    caption: string;
    visualPrompt: string;
    cameraAngle: string;
    mood: string;
    imageUrl: string | null;
    dialogueJson: StorybookDialogueLine[];
    panelsJson: StorybookPanelSlot[];
  }>;
  const [updated] = await db
    .update(storybookBlocks)
    .set({
      ...(body.title !== undefined && { title: body.title.slice(0, 220) }),
      ...(body.textContent !== undefined && { textContent: body.textContent.slice(0, 12_000) }),
      ...(body.caption !== undefined && { caption: body.caption.slice(0, 1_000) }),
      ...(body.visualPrompt !== undefined && { visualPrompt: body.visualPrompt.slice(0, 6_000) }),
      ...(body.cameraAngle !== undefined && { cameraAngle: body.cameraAngle.slice(0, 180) }),
      ...(body.mood !== undefined && { mood: body.mood.slice(0, 180) }),
      ...(body.imageUrl !== undefined && { imageUrl: body.imageUrl }),
      ...(Array.isArray(body.dialogueJson) && { dialogueJson: body.dialogueJson.slice(0, 24) }),
      ...(Array.isArray(body.panelsJson) && { panelsJson: body.panelsJson.slice(0, 3) }),
      qualityStatus: "unchecked",
      updatedAt: new Date(),
    })
    .where(eq(storybookBlocks.id, block.id))
    .returning();
  return NextResponse.json({ block: updated });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; blockId: string }> }
) {
  const { id: projectId, blockId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const block = await findBlock(projectId, blockId);
  if (!block) return NextResponse.json({ error: "Block not found" }, { status: 404 });
  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const panelOrderValue = formData.get("panelOrder");
  const panelOrder = panelOrderValue ? Number(panelOrderValue) : undefined;
  if (!file) return NextResponse.json({ error: "Missing file" }, { status: 400 });
  const validation = validateImageUpload(file);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const directory = path.resolve(
    UPLOAD_DIR,
    "projects",
    projectId,
    "storybooks",
    block.bookId,
    "artwork"
  );
  fs.mkdirSync(directory, { recursive: true });
  const absolute = path.join(directory, `${genId()}.${validation.ext}`);
  fs.writeFileSync(absolute, Buffer.from(await file.arrayBuffer()));
  const storedPath = path.relative(process.cwd(), absolute).replace(/\\/g, "/");
  const createdAt = new Date().toISOString();

  if (panelOrder) {
    const panels = asArray<StorybookPanelSlot>(block.panelsJson);
    const target = panels.find((panel) => panel.panelOrder === panelOrder);
    if (!target) {
      fs.unlinkSync(absolute);
      return NextResponse.json({ error: "Panel slot not found" }, { status: 404 });
    }
    const versions = asArray<StorybookVersionEntry>(target.versions);
    const entry: StorybookVersionEntry = {
      version: versions.length + 1,
      imageUrl: storedPath,
      sourceType: "uploaded",
      prompt: `Manual upload: ${file.name}`,
      createdAt,
    };
    const nextPanels = panels.map((panel) =>
      panel.panelOrder === panelOrder
        ? { ...panel, imageUrl: storedPath, versions: [...versions, entry] }
        : panel
    );
    const [updated] = await db
      .update(storybookBlocks)
      .set({
        panelsJson: nextPanels,
        status: nextPanels.every((panel) => Boolean(panel.imageUrl)) ? "ready" : "planned",
        qualityStatus: "unchecked",
        updatedAt: new Date(),
      })
      .where(eq(storybookBlocks.id, block.id))
      .returning();
    return NextResponse.json({ block: updated, imageUrl: storedPath }, { status: 201 });
  }

  const versions = asArray<StorybookVersionEntry>(block.versionsJson);
  const entry: StorybookVersionEntry = {
    version: versions.length + 1,
    imageUrl: storedPath,
    sourceType: "uploaded",
    prompt: `Manual upload: ${file.name}`,
    createdAt,
  };
  const [updated] = await db
    .update(storybookBlocks)
    .set({
      imageUrl: storedPath,
      versionsJson: [...versions, entry],
      status: "ready",
      qualityStatus: "unchecked",
      updatedAt: new Date(),
    })
    .where(eq(storybookBlocks.id, block.id))
    .returning();
  return NextResponse.json({ block: updated, imageUrl: storedPath }, { status: 201 });
}

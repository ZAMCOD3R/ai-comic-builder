import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comicPages, comicTextObjects } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import type { ComicTailDirection, ComicTextType } from "@/lib/comic/types";

const TYPE_ALIASES: Record<string, ComicTextType> = {
  speech: "speech_bubble",
  speech_bubble: "speech_bubble",
  thought: "thought_bubble",
  thought_bubble: "thought_bubble",
  whisper: "whisper_bubble",
  whisper_bubble: "whisper_bubble",
  shout: "shout_bubble",
  shout_bubble: "shout_bubble",
  narration: "narration_box",
  narration_box: "narration_box",
  caption: "caption_box",
  caption_box: "caption_box",
  sfx: "sfx",
};

function normalizeTextType(val?: string): ComicTextType {
  if (!val) return "speech_bubble";
  return TYPE_ALIASES[val] ?? "speech_bubble";
}

function clamp01(n: number, min = 0.02, max = 0.98): number {
  return Math.max(min, Math.min(max, n));
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    panelId?: string | null;
    type?: string;
    speakerCharacterId?: string | null;
    speakerName?: string | null;
    content?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    fontFamily?: string;
    fontSize?: number;
    textAlign?: "left" | "center" | "right";
    bgColor?: string;
    borderColor?: string;
    textColor?: string;
    tailDirection?: ComicTailDirection;
    readingOrder?: number;
  };

  if (!body.pageId) {
    return NextResponse.json({ error: "pageId is required" }, { status: 400 });
  }

  const [page] = await db
    .select()
    .from(comicPages)
    .where(and(eq(comicPages.id, body.pageId), eq(comicPages.issueId, issueId)));
  if (!page) {
    return NextResponse.json({ error: "Comic page not found" }, { status: 404 });
  }

  const objType: ComicTextType = normalizeTextType(body.type);
  const existing = await db
    .select({ id: comicTextObjects.id })
    .from(comicTextObjects)
    .where(eq(comicTextObjects.pageId, page.id));

  const now = new Date();
  const objId = genId();
  const defaultBg =
    objType === "narration_box" || objType === "caption_box"
      ? "#fef3c7"
      : objType === "sfx"
        ? "transparent"
        : "#ffffff";
  const defaultText = objType === "sfx" ? "#dc2626" : "#111827";

  const record = {
    id: objId,
    panelId: body.panelId || null,
    pageId: page.id,
    issueId,
    projectId,
    type: objType,
    speakerCharacterId: body.speakerCharacterId || null,
    speakerName: body.speakerName ?? null,
    content: body.content?.trim() || (objType === "sfx" ? "KRAAK!" : "New dialogue line"),
    x: typeof body.x === "number" ? clamp01(body.x) : 0.14,
    y: typeof body.y === "number" ? clamp01(body.y) : 0.12,
    width: typeof body.width === "number" ? clamp01(body.width, 0.08, 0.75) : 0.24,
    height: typeof body.height === "number" ? clamp01(body.height, 0.05, 0.5) : 0.1,
    fontFamily: body.fontFamily || "comic_sans",
    fontSize:
      typeof body.fontSize === "number"
        ? Math.max(9, Math.min(64, Math.round(body.fontSize)))
        : objType === "sfx"
          ? 28
          : 15,
    textAlign: body.textAlign || "center",
    bgColor: body.bgColor || defaultBg,
    borderColor: body.borderColor || "#111827",
    textColor: body.textColor || defaultText,
    tailDirection:
      body.tailDirection ||
      (objType === "speech_bubble" || objType === "shout_bubble" ? "bottom_left" : "none"),
    tailTargetX: null,
    tailTargetY: null,
    layerOrder: existing.length + 1,
    readingOrder: body.readingOrder ?? existing.length + 1,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(comicTextObjects).values(record);
  const [created] = await db
    .select()
    .from(comicTextObjects)
    .where(eq(comicTextObjects.id, objId));

  return NextResponse.json({ textObject: created }, { status: 201 });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    textObjectId?: string;
    panelId?: string | null;
    type?: string;
    speakerCharacterId?: string | null;
    speakerName?: string | null;
    content?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    fontFamily?: string;
    fontSize?: number;
    textAlign?: "left" | "center" | "right";
    bgColor?: string;
    borderColor?: string;
    textColor?: string;
    tailDirection?: ComicTailDirection;
    tailTargetX?: number | null;
    tailTargetY?: number | null;
    layerOrder?: number;
    readingOrder?: number;
  };

  if (!body.textObjectId) {
    return NextResponse.json({ error: "textObjectId is required" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(comicTextObjects)
    .where(
      and(
        eq(comicTextObjects.id, body.textObjectId),
        eq(comicTextObjects.issueId, issueId)
      )
    );
  if (!existing) {
    return NextResponse.json({ error: "Text object not found" }, { status: 404 });
  }

  const updates: Partial<typeof comicTextObjects.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (body.panelId !== undefined) updates.panelId = body.panelId;
  if (body.type) updates.type = normalizeTextType(body.type);
  if (body.speakerCharacterId !== undefined) updates.speakerCharacterId = body.speakerCharacterId;
  if (body.speakerName !== undefined) updates.speakerName = body.speakerName;
  if (typeof body.content === "string") updates.content = body.content;
  if (typeof body.x === "number") updates.x = clamp01(body.x, 0, 0.96);
  if (typeof body.y === "number") updates.y = clamp01(body.y, 0, 0.96);
  if (typeof body.width === "number") updates.width = clamp01(body.width, 0.06, 0.85);
  if (typeof body.height === "number") updates.height = clamp01(body.height, 0.04, 0.6);
  if (typeof body.fontFamily === "string") updates.fontFamily = body.fontFamily;
  if (typeof body.fontSize === "number") {
    updates.fontSize = Math.max(9, Math.min(72, Math.round(body.fontSize)));
  }
  if (body.textAlign) updates.textAlign = body.textAlign;
  if (typeof body.bgColor === "string") updates.bgColor = body.bgColor;
  if (typeof body.borderColor === "string") updates.borderColor = body.borderColor;
  if (typeof body.textColor === "string") updates.textColor = body.textColor;
  if (body.tailDirection) updates.tailDirection = body.tailDirection;
  if (body.tailTargetX !== undefined) updates.tailTargetX = body.tailTargetX;
  if (body.tailTargetY !== undefined) updates.tailTargetY = body.tailTargetY;
  if (typeof body.layerOrder === "number") updates.layerOrder = body.layerOrder;
  if (typeof body.readingOrder === "number") updates.readingOrder = body.readingOrder;

  await db
    .update(comicTextObjects)
    .set(updates)
    .where(eq(comicTextObjects.id, existing.id));

  const [updated] = await db
    .select()
    .from(comicTextObjects)
    .where(eq(comicTextObjects.id, existing.id));

  return NextResponse.json({ textObject: updated });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const qId = url.searchParams.get("textObjectId");
  const body = qId ? {} : ((await request.json().catch(() => ({}))) as { textObjectId?: string });
  const textObjectId = qId || body.textObjectId;

  if (!textObjectId) {
    return NextResponse.json({ error: "textObjectId is required" }, { status: 400 });
  }

  const [existing] = await db
    .select({ id: comicTextObjects.id })
    .from(comicTextObjects)
    .where(
      and(eq(comicTextObjects.id, textObjectId), eq(comicTextObjects.issueId, issueId))
    );
  if (!existing) {
    return NextResponse.json({ error: "Text object not found" }, { status: 404 });
  }

  await db.delete(comicTextObjects).where(eq(comicTextObjects.id, textObjectId));
  return NextResponse.json({ deleted: true, textObjectId });
}

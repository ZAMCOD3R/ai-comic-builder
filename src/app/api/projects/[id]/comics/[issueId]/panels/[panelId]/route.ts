import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  comicIssues,
  comicPages,
  comicPanelAssets,
  comicPanels,
  comicTextObjects,
} from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { resolvePagePanelRects } from "@/lib/comic/layouts";
import { evaluatePanelQuality, generateComicPanelArtwork } from "@/lib/comic/panel-generator";
import { type ComicTextObjectDTO } from "@/lib/comic/types";
import { validateImageUpload } from "@/lib/upload-validation";
import { id as genId } from "@/lib/id";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string; panelId: string }> }
) {
  const { id: projectId, issueId, panelId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  const [panel] = await db
    .select()
    .from(comicPanels)
    .where(and(eq(comicPanels.id, panelId), eq(comicPanels.issueId, issueId)));
  if (!issue || !panel) {
    return NextResponse.json({ error: "Comic panel not found" }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }
    const validation = validateImageUpload(file);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const outDir = path.resolve(
      UPLOAD_DIR,
      "projects",
      projectId,
      "comics",
      issueId,
      "panels",
      panelId
    );
    fs.mkdirSync(outDir, { recursive: true });
    const filename = `uploaded-${genId()}.${validation.ext}`;
    const absPath = path.join(outDir, filename);
    const bytes = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(absPath, bytes);
    const storedRelPath = path.relative(process.cwd(), absPath).replace(/\\/g, "/");

    const latestAsset = await db
      .select({ assetVersion: comicPanelAssets.assetVersion })
      .from(comicPanelAssets)
      .where(eq(comicPanelAssets.panelId, panel.id))
      .orderBy(desc(comicPanelAssets.assetVersion))
      .limit(1);
    const nextVer = (latestAsset[0]?.assetVersion ?? 0) + 1;
    const assetId = genId();
    const now = new Date();

    const [page] = await db.select().from(comicPages).where(eq(comicPages.id, panel.pageId));
    const pageTexts = await db
      .select()
      .from(comicTextObjects)
      .where(eq(comicTextObjects.pageId, panel.pageId));
    const projChars = new Set(
      (
        await db
          .select({ id: characters.id })
          .from(characters)
          .where(eq(characters.projectId, projectId))
      ).map((c) => c.id)
    );
    const rects = page
      ? resolvePagePanelRects({
          layoutId: page.layoutId,
          pageWidth: issue.pageWidth,
          pageHeight: issue.pageHeight,
          gutterPx: page.gutterPx,
          readingDirection: issue.readingDirection,
        })
      : [];
    const rect = rects.find((r) => r.panelOrder === panel.panelOrder);
    const qc = evaluatePanelQuality({
      panel,
      assetFileUrl: storedRelPath,
      existingCharIds: projChars,
      panelRect: rect,
      pageWidth: issue.pageWidth,
      pageHeight: issue.pageHeight,
      textObjects: pageTexts as unknown as ComicTextObjectDTO[],
    });

    db.transaction((tx) => {
      tx.update(comicPanelAssets)
        .set({ isActive: 0, updatedAt: now })
        .where(eq(comicPanelAssets.panelId, panel.id))
        .run();

      tx.insert(comicPanelAssets)
        .values({
          id: assetId,
          panelId: panel.id,
          pageId: panel.pageId,
          issueId,
          projectId,
          assetVersion: nextVer,
          isActive: 1,
          isApproved: 0,
          status: "completed",
          prompt: panel.prompt || "Custom uploaded artwork",
          fileUrl: storedRelPath,
          sourceType: "uploaded",
          modelProvider: null,
          modelId: null,
          referenceAssetIds: [],
          meta: { originalFilename: file.name },
          createdAt: now,
          updatedAt: now,
        })
        .run();

      tx.update(comicPanels)
        .set({
          activeAssetId: assetId,
          qualityStatus: qc.status,
          qualityNotes: JSON.stringify(qc.notes),
          status: "completed",
          updatedAt: now,
        })
        .where(eq(comicPanels.id, panel.id))
        .run();
    });

    const [created] = await db
      .select()
      .from(comicPanelAssets)
      .where(eq(comicPanelAssets.id, assetId));

    return NextResponse.json({ asset: created, quality: qc }, { status: 201 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "generate" | "qc";
    modelConfig?: ModelConfigPayload;
    customPrompt?: string;
  };

  if (body.action === "qc") {
    const [page] = await db.select().from(comicPages).where(eq(comicPages.id, panel.pageId));
    const [activeAsset] = panel.activeAssetId
      ? await db
          .select()
          .from(comicPanelAssets)
          .where(eq(comicPanelAssets.id, panel.activeAssetId))
      : [];
    const pageTexts = await db
      .select()
      .from(comicTextObjects)
      .where(eq(comicTextObjects.pageId, panel.pageId));
    const projChars = new Set(
      (
        await db
          .select({ id: characters.id })
          .from(characters)
          .where(eq(characters.projectId, projectId))
      ).map((c) => c.id)
    );
    const rects = page
      ? resolvePagePanelRects({
          layoutId: page.layoutId,
          pageWidth: issue.pageWidth,
          pageHeight: issue.pageHeight,
          gutterPx: page.gutterPx,
          readingDirection: issue.readingDirection,
        })
      : [];
    const rect = rects.find((r) => r.panelOrder === panel.panelOrder);
    const qc = evaluatePanelQuality({
      panel,
      assetFileUrl: activeAsset?.fileUrl || null,
      existingCharIds: projChars,
      panelRect: rect,
      pageWidth: issue.pageWidth,
      pageHeight: issue.pageHeight,
      textObjects: pageTexts as unknown as ComicTextObjectDTO[],
    });

    await db
      .update(comicPanels)
      .set({
        qualityStatus: qc.status,
        qualityNotes: JSON.stringify(qc.notes),
        updatedAt: new Date(),
      })
      .where(eq(comicPanels.id, panel.id));

    return NextResponse.json({ quality: qc });
  }

  try {
    const res = await generateComicPanelArtwork({
      projectId,
      issueId,
      pageId: panel.pageId,
      panelId: panel.id,
      modelConfig: body.modelConfig,
      customPrompt: body.customPrompt,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Panel artwork generation failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string; panelId: string }> }
) {
  const { id: projectId, issueId, panelId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [panel] = await db
    .select()
    .from(comicPanels)
    .where(and(eq(comicPanels.id, panelId), eq(comicPanels.issueId, issueId)));
  if (!panel) {
    return NextResponse.json({ error: "Comic panel not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    description?: string;
    cameraAngle?: string;
    cameraFraming?: string;
    framing?: string;
    actions?: string;
    expressions?: string;
    lighting?: string;
    compositionNotes?: string;
    continuityNotes?: string;
    preferredSize?: string;
    prompt?: string;
    characterIds?: string[];
    costumeOverrides?: Record<string, string>;
    cropX?: number;
    cropY?: number;
    cropScale?: number;
    activateAssetId?: string;
    approve?: boolean;
  };

  const now = new Date();

  if (body.activateAssetId) {
    const [target] = await db
      .select()
      .from(comicPanelAssets)
      .where(
        and(
          eq(comicPanelAssets.id, body.activateAssetId),
          eq(comicPanelAssets.panelId, panel.id)
        )
      );
    if (!target) {
      return NextResponse.json({ error: "Panel asset version not found" }, { status: 404 });
    }
    db.transaction((tx) => {
      tx.update(comicPanelAssets)
        .set({ isActive: 0, updatedAt: now })
        .where(eq(comicPanelAssets.panelId, panel.id))
        .run();
      tx.update(comicPanelAssets)
        .set({ isActive: 1, updatedAt: now })
        .where(eq(comicPanelAssets.id, target.id))
        .run();
      tx.update(comicPanels)
        .set({ activeAssetId: target.id, updatedAt: now })
        .where(eq(comicPanels.id, panel.id))
        .run();
    });
  }

  if (typeof body.approve === "boolean") {
    const targetAssetId = body.activateAssetId || panel.activeAssetId;
    if (targetAssetId) {
      await db
        .update(comicPanelAssets)
        .set({ isApproved: body.approve ? 1 : 0, updatedAt: now })
        .where(
          and(eq(comicPanelAssets.id, targetAssetId), eq(comicPanelAssets.panelId, panel.id))
        );
    }
    if (body.approve) {
      await db
        .update(comicPanels)
        .set({ qualityStatus: "passed", status: "approved", updatedAt: now })
        .where(eq(comicPanels.id, panel.id));
    }
  }

  const updates: Partial<typeof comicPanels.$inferInsert> = { updatedAt: now };
  if (typeof body.description === "string") updates.description = body.description;
  if (typeof body.cameraAngle === "string") updates.cameraAngle = body.cameraAngle;
  const nextFraming = body.cameraFraming ?? body.framing;
  if (typeof nextFraming === "string") updates.cameraFraming = nextFraming;
  if (typeof body.actions === "string") updates.actions = body.actions;
  if (typeof body.expressions === "string") updates.expressions = body.expressions;
  if (typeof body.lighting === "string") updates.lighting = body.lighting;
  if (typeof body.compositionNotes === "string") updates.compositionNotes = body.compositionNotes;
  if (typeof body.continuityNotes === "string") updates.continuityNotes = body.continuityNotes;
  if (typeof body.preferredSize === "string") updates.preferredSize = body.preferredSize;
  if (typeof body.prompt === "string") updates.prompt = body.prompt;
  if (Array.isArray(body.characterIds)) updates.characterIds = body.characterIds;
  if (body.costumeOverrides && typeof body.costumeOverrides === "object") {
    updates.costumeOverridesJson = JSON.stringify(body.costumeOverrides);
  }
  if (typeof body.cropX === "number") {
    updates.cropX = Math.max(0, Math.min(1, body.cropX));
  }
  if (typeof body.cropY === "number") {
    updates.cropY = Math.max(0, Math.min(1, body.cropY));
  }
  if (typeof body.cropScale === "number") {
    updates.cropScale = Math.max(0.5, Math.min(3, body.cropScale));
  }

  if (Object.keys(updates).length > 1) {
    await db.update(comicPanels).set(updates).where(eq(comicPanels.id, panel.id));
  }

  const [updated] = await db
    .select()
    .from(comicPanels)
    .where(eq(comicPanels.id, panel.id));
  const assets = await db
    .select()
    .from(comicPanelAssets)
    .where(eq(comicPanelAssets.panelId, panel.id))
    .orderBy(desc(comicPanelAssets.assetVersion));

  return NextResponse.json({ panel: { ...updated, assets } });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string; panelId: string }> }
) {
  const { id: projectId, issueId, panelId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [panel] = await db
    .select()
    .from(comicPanels)
    .where(and(eq(comicPanels.id, panelId), eq(comicPanels.issueId, issueId)));
  if (!panel) {
    return NextResponse.json({ error: "Comic panel not found" }, { status: 404 });
  }

  const now = new Date();
  db.transaction((tx) => {
    tx.delete(comicPanels).where(eq(comicPanels.id, panel.id)).run();
    const remaining = tx
      .select()
      .from(comicPanels)
      .where(eq(comicPanels.pageId, panel.pageId))
      .orderBy(asc(comicPanels.panelOrder))
      .all();
    remaining.forEach((p, idx) => {
      tx.update(comicPanels)
        .set({ panelOrder: idx + 1, updatedAt: now })
        .where(eq(comicPanels.id, p.id))
        .run();
    });
  });

  return NextResponse.json({ deleted: true, panelId });
}

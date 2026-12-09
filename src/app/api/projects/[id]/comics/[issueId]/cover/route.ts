import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comicCovers, comicIssues } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { generateComicCoverArtwork } from "@/lib/comic/panel-generator";
import type { ComicCoverTypography } from "@/lib/comic/types";
import { validateImageUpload } from "@/lib/upload-validation";
import { id as genId } from "@/lib/id";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const covers = await db
    .select()
    .from(comicCovers)
    .where(and(eq(comicCovers.issueId, issueId), eq(comicCovers.projectId, projectId)))
    .orderBy(desc(comicCovers.versionNum));

  return NextResponse.json({ covers });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  if (!issue) {
    return NextResponse.json({ error: "Comic issue not found" }, { status: 404 });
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

    const outDir = path.resolve(UPLOAD_DIR, "projects", projectId, "comics", issueId, "covers");
    fs.mkdirSync(outDir, { recursive: true });
    const filename = `uploaded-cover-${genId()}.${validation.ext}`;
    const absPath = path.join(outDir, filename);
    fs.writeFileSync(absPath, Buffer.from(await file.arrayBuffer()));
    const storedRelPath = path.relative(process.cwd(), absPath).replace(/\\/g, "/");

    const latest = await db
      .select({ versionNum: comicCovers.versionNum })
      .from(comicCovers)
      .where(eq(comicCovers.issueId, issue.id))
      .orderBy(desc(comicCovers.versionNum))
      .limit(1);
    const nextVer = (latest[0]?.versionNum ?? 0) + 1;
    const coverId = genId();
    const now = new Date();
    const titleText = String(formData.get("titleText") || issue.title);
    const subtitleText = String(formData.get("subtitleText") || "");
    const issueBadgeText = String(formData.get("issueBadgeText") || `#${issue.issueNumber}`);

    db.transaction((tx) => {
      tx.update(comicCovers)
        .set({ isActive: 0, updatedAt: now })
        .where(eq(comicCovers.issueId, issue.id))
        .run();
      tx.insert(comicCovers)
        .values({
          id: coverId,
          issueId: issue.id,
          projectId,
          versionNum: nextVer,
          titleText,
          subtitleText,
          issueBadgeText,
          characterIds: [],
          prompt: "Uploaded cover illustration",
          artworkUrl: storedRelPath,
          renderedCoverUrl: null,
          sourceType: "uploaded",
          modelProvider: null,
          modelId: null,
          typographyJson: {
            fontStyle: "impact_bold",
            titleColor: "#ffffff",
            accentColor: "#ef4444",
            layout: "top_banner",
          },
          isActive: 1,
          isApproved: 0,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });

    const [cover] = await db.select().from(comicCovers).where(eq(comicCovers.id, coverId));
    return NextResponse.json({ cover }, { status: 201 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    modelConfig?: ModelConfigPayload;
    titleText?: string;
    subtitleText?: string;
    issueBadgeText?: string;
    characterIds?: string[];
    customPrompt?: string;
    typography?: ComicCoverTypography;
  };

  try {
    const cover = await generateComicCoverArtwork({
      projectId,
      issueId,
      modelConfig: body.modelConfig,
      titleText: body.titleText || issue.title,
      subtitleText: body.subtitleText || "",
      issueBadgeText: body.issueBadgeText || `#${issue.issueNumber}`,
      characterIds: Array.isArray(body.characterIds) ? body.characterIds : [],
      customPrompt: body.customPrompt,
      typography: body.typography,
    });
    return NextResponse.json({ cover }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Cover generation failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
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
    coverId?: string;
    activateCoverId?: string;
    titleText?: string;
    subtitleText?: string;
    issueBadgeText?: string;
    characterIds?: string[];
    prompt?: string;
    typography?: ComicCoverTypography;
    approve?: boolean;
  };

  const targetId = body.activateCoverId || body.coverId;
  if (!targetId) {
    return NextResponse.json({ error: "coverId or activateCoverId is required" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(comicCovers)
    .where(and(eq(comicCovers.id, targetId), eq(comicCovers.issueId, issueId)));
  if (!existing) {
    return NextResponse.json({ error: "Cover version not found" }, { status: 404 });
  }

  const now = new Date();
  if (body.activateCoverId) {
    db.transaction((tx) => {
      tx.update(comicCovers)
        .set({ isActive: 0, updatedAt: now })
        .where(eq(comicCovers.issueId, issueId))
        .run();
      tx.update(comicCovers)
        .set({ isActive: 1, updatedAt: now })
        .where(eq(comicCovers.id, existing.id))
        .run();
    });
  }

  const updates: Partial<typeof comicCovers.$inferInsert> = { updatedAt: now };
  if (typeof body.titleText === "string") updates.titleText = body.titleText;
  if (typeof body.subtitleText === "string") updates.subtitleText = body.subtitleText;
  if (typeof body.issueBadgeText === "string") updates.issueBadgeText = body.issueBadgeText;
  if (Array.isArray(body.characterIds)) updates.characterIds = body.characterIds;
  if (typeof body.prompt === "string") updates.prompt = body.prompt;
  if (body.typography) updates.typographyJson = body.typography;
  if (typeof body.approve === "boolean") {
    if (body.approve) {
      db.transaction((tx) => {
        tx.update(comicCovers)
          .set({ isApproved: 0, updatedAt: now })
          .where(eq(comicCovers.issueId, issueId))
          .run();
        tx.update(comicCovers)
          .set({ isApproved: 1, isActive: 1, updatedAt: now })
          .where(eq(comicCovers.id, existing.id))
          .run();
      });
    } else {
      updates.isApproved = 0;
    }
  }

  if (Object.keys(updates).length > 1) {
    await db.update(comicCovers).set(updates).where(eq(comicCovers.id, existing.id));
  }

  const [updated] = await db
    .select()
    .from(comicCovers)
    .where(eq(comicCovers.id, existing.id));

  return NextResponse.json({ cover: updated });
}

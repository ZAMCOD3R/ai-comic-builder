import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  comicExportJobs,
  comicIssues,
  comicPages,
  comicPanels,
  comicPanelAssets,
  comicTextObjects,
} from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { loadFullComicIssueData } from "@/lib/comic/exporter";
import { DIMENSION_PRESETS, type DimensionPreset } from "@/lib/comic/types";
import { id as genId } from "@/lib/id";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [owned] = await db
    .select({ id: comicIssues.id })
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  if (!owned) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const full = await loadFullComicIssueData(issueId);
  const projectChars = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));
  const exportJobs = await db
    .select()
    .from(comicExportJobs)
    .where(eq(comicExportJobs.issueId, issueId))
    .orderBy(desc(comicExportJobs.createdAt));

  return NextResponse.json({
    ...full,
    characters: projectChars,
    exportJobs,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [existing] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  if (!existing) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    action: "approve_plan";
    title: string;
    seriesTitle: string;
    issueNumber: number;
    targetPageCount: number;
    readingDirection: "ltr" | "rtl";
    dimensionPreset: DimensionPreset;
    pageWidth: number;
    pageHeight: number;
    visualStyle: string;
    includeCover: number;
    includeCredits: number;
    creditsText: string;
  }>;

  const now = new Date();
  if (body.action === "approve_plan") {
    const pages = await db
      .select({ id: comicPages.id })
      .from(comicPages)
      .where(eq(comicPages.issueId, issueId));
    if (pages.length === 0) {
      return NextResponse.json(
        { error: "Generate or add at least one page before approving the plan." },
        { status: 400 }
      );
    }
    const [updated] = await db
      .update(comicIssues)
      .set({
        status: "plan_approved",
        planApprovedAt: now,
        updatedAt: now,
      })
      .where(eq(comicIssues.id, issueId))
      .returning();
    return NextResponse.json({ issue: updated });
  }

  let nextW = existing.pageWidth;
  let nextH = existing.pageHeight;
  if (body.dimensionPreset && body.dimensionPreset !== "custom" && body.dimensionPreset in DIMENSION_PRESETS) {
    nextW = DIMENSION_PRESETS[body.dimensionPreset].width;
    nextH = DIMENSION_PRESETS[body.dimensionPreset].height;
  } else if (body.pageWidth || body.pageHeight) {
    nextW = Math.max(600, Math.min(3600, body.pageWidth || existing.pageWidth));
    nextH = Math.max(800, Math.min(4800, body.pageHeight || existing.pageHeight));
  }

  const [updated] = await db
    .update(comicIssues)
    .set({
      ...(body.title !== undefined && body.title.trim() && { title: body.title.trim() }),
      ...(body.seriesTitle !== undefined && { seriesTitle: body.seriesTitle.trim() }),
      ...(body.issueNumber !== undefined && { issueNumber: Math.max(1, body.issueNumber) }),
      ...(body.targetPageCount !== undefined && {
        targetPageCount: Math.max(1, Math.min(40, body.targetPageCount)),
      }),
      ...(body.readingDirection !== undefined && {
        readingDirection: body.readingDirection === "rtl" ? "rtl" : "ltr",
      }),
      ...(body.dimensionPreset !== undefined && { dimensionPreset: body.dimensionPreset }),
      pageWidth: nextW,
      pageHeight: nextH,
      ...(body.visualStyle !== undefined && { visualStyle: body.visualStyle }),
      ...(body.includeCover !== undefined && { includeCover: body.includeCover ? 1 : 0 }),
      ...(body.includeCredits !== undefined && { includeCredits: body.includeCredits ? 1 : 0 }),
      ...(body.creditsText !== undefined && { creditsText: body.creditsText }),
      updatedAt: now,
    })
    .where(eq(comicIssues.id, issueId))
    .returning();

  return NextResponse.json({ issue: updated });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (body.action !== "duplicate") {
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  }

  const full = await loadFullComicIssueData(issueId);
  if (full.issue.projectId !== projectId) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const newIssueId = genId();
  const now = new Date();
  db.transaction((tx) => {
    tx.insert(comicIssues)
      .values({
        ...full.issue,
        id: newIssueId,
        title: `${full.issue.title} (Copy)`,
        issueNumber: full.issue.issueNumber + 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    for (const pg of full.pages) {
      const newPageId = genId();
      tx.insert(comicPages)
        .values({
          id: newPageId,
          issueId: newIssueId,
          projectId,
          pageNumber: pg.pageNumber,
          pageType: pg.pageType,
          title: pg.title,
          purpose: pg.purpose,
          beatSummary: pg.beatSummary,
          pacing: pg.pacing,
          layoutId: pg.layoutId,
          gutterPx: pg.gutterPx,
          borderPx: pg.borderPx,
          backgroundColor: pg.backgroundColor,
          status: pg.status as typeof comicPages.$inferInsert.status,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const panelIdMap = new Map<string, string>();
      for (const pn of pg.panels) {
        const newPanelId = genId();
        panelIdMap.set(pn.id, newPanelId);
        let newActiveAssetId: string | null = null;
        const clonedAssets: Array<typeof comicPanelAssets.$inferInsert> = [];
        for (const a of pn.assets || []) {
          const aid = genId();
          if (a.id === pn.activeAssetId) newActiveAssetId = aid;
          clonedAssets.push({
            id: aid,
            panelId: newPanelId,
            pageId: newPageId,
            issueId: newIssueId,
            projectId,
            assetVersion: a.assetVersion,
            isActive: a.isActive,
            isApproved: a.isApproved,
            status: a.status as typeof comicPanelAssets.$inferInsert.status,
            prompt: a.prompt,
            fileUrl: a.fileUrl,
            sourceType: a.sourceType as typeof comicPanelAssets.$inferInsert.sourceType,
            modelProvider: a.modelProvider,
            modelId: a.modelId,
            referenceAssetIds: a.referenceAssetIds || [],
            createdAt: now,
            updatedAt: now,
          });
        }

        tx.insert(comicPanels)
          .values({
            id: newPanelId,
            pageId: newPageId,
            issueId: newIssueId,
            projectId,
            panelOrder: pn.panelOrder,
            description: pn.description,
            visualObjective: pn.visualObjective,
            cameraFraming: pn.cameraFraming,
            cameraAngle: pn.cameraAngle,
            characterIds: pn.characterIds,
            costumeOverridesJson: pn.costumeOverridesJson,
            environmentDesc: pn.environmentDesc,
            actions: pn.actions,
            expressions: pn.expressions,
            lighting: pn.lighting,
            compositionNotes: pn.compositionNotes,
            continuityNotes: pn.continuityNotes,
            preferredSize: pn.preferredSize,
            prompt: pn.prompt,
            activeAssetId: newActiveAssetId,
            cropX: pn.cropX,
            cropY: pn.cropY,
            cropScale: pn.cropScale,
            qualityStatus: pn.qualityStatus,
            qualityNotes: pn.qualityNotes,
            status: pn.status as typeof comicPanels.$inferInsert.status,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        for (const ca of clonedAssets) {
          tx.insert(comicPanelAssets).values(ca).run();
        }
      }

      for (const txObj of pg.textObjects) {
        tx.insert(comicTextObjects)
          .values({
            ...txObj,
            id: genId(),
            panelId: txObj.panelId ? panelIdMap.get(txObj.panelId) ?? null : null,
            pageId: newPageId,
            issueId: newIssueId,
            projectId,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
    }
  });

  const [duplicated] = await db
    .select()
    .from(comicIssues)
    .where(eq(comicIssues.id, newIssueId));

  return NextResponse.json({ issue: duplicated }, { status: 201 });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await db
    .delete(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  return new NextResponse(null, { status: 204 });
}

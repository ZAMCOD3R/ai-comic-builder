import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  comicExportJobs,
  comicIssues,
  comicPages,
  comicPanels,
  storyFoundations,
} from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import { DIMENSION_PRESETS, type DimensionPreset } from "@/lib/comic/types";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const issues = await db
    .select()
    .from(comicIssues)
    .where(eq(comicIssues.projectId, projectId))
    .orderBy(desc(comicIssues.createdAt));

  const pages = await db
    .select({ id: comicPages.id, issueId: comicPages.issueId })
    .from(comicPages)
    .where(eq(comicPages.projectId, projectId));

  const panels = await db
    .select({ id: comicPanels.id, issueId: comicPanels.issueId, status: comicPanels.status })
    .from(comicPanels)
    .where(eq(comicPanels.projectId, projectId));

  const exportsList = await db
    .select()
    .from(comicExportJobs)
    .where(eq(comicExportJobs.projectId, projectId))
    .orderBy(desc(comicExportJobs.createdAt));

  const projectChars = await db
    .select({
      id: characters.id,
      name: characters.name,
      approvalStatus: characters.approvalStatus,
      approvedAssetId: characters.approvedAssetId,
      referenceImage: characters.referenceImage,
      universeName: characters.universeName,
      role: characters.role,
    })
    .from(characters)
    .where(eq(characters.projectId, projectId));

  const approvedStories = await db
    .select({
      id: storyFoundations.id,
      title: storyFoundations.title,
      versionNum: storyFoundations.versionNum,
      status: storyFoundations.status,
      logline: storyFoundations.logline,
    })
    .from(storyFoundations)
    .where(
      and(
        eq(storyFoundations.projectId, projectId),
        eq(storyFoundations.status, "approved")
      )
    )
    .orderBy(desc(storyFoundations.versionNum));

  return NextResponse.json({
    project: {
      id: project.id,
      title: project.title,
      creationMode: project.creationMode,
      theoryWorkflowStage: project.theoryWorkflowStage,
      approvedStoryVersionId: project.approvedStoryVersionId,
    },
    approvedStories,
    characters: projectChars,
    issues: issues.map((iss) => ({
      ...iss,
      pageCount: pages.filter((p) => p.issueId === iss.id).length,
      panelCount: panels.filter((pn) => pn.issueId === iss.id).length,
      completedPanelCount: panels.filter(
        (pn) => pn.issueId === iss.id && (pn.status === "completed" || pn.status === "approved")
      ).length,
      latestExport: exportsList.find((e) => e.issueId === iss.id) ?? null,
    })),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    title: string;
    seriesTitle: string;
    issueNumber: number;
    storyVersionId: string;
    targetPageCount: number;
    readingDirection: "ltr" | "rtl";
    dimensionPreset: DimensionPreset;
    pageWidth: number;
    pageHeight: number;
    visualStyle: string;
    creditsText: string;
  }>;

  const title = (body.title || "").trim() || `${project.title} #1`;
  const preset = body.dimensionPreset || "digital_portrait";
  const dims =
    preset !== "custom" && preset in DIMENSION_PRESETS
      ? DIMENSION_PRESETS[preset]
      : {
          width: Math.max(600, Math.min(3600, body.pageWidth || 1200)),
          height: Math.max(800, Math.min(4800, body.pageHeight || 1800)),
        };

  const now = new Date();
  const [created] = await db
    .insert(comicIssues)
    .values({
      id: genId(),
      projectId,
      seriesTitle: (body.seriesTitle || project.title).trim(),
      issueNumber: Math.max(1, Number(body.issueNumber) || 1),
      title,
      storyVersionId: body.storyVersionId || project.approvedStoryVersionId || null,
      targetPageCount: Math.max(1, Math.min(40, Number(body.targetPageCount) || 6)),
      readingDirection: body.readingDirection === "rtl" ? "rtl" : "ltr",
      pageWidth: dims.width,
      pageHeight: dims.height,
      dimensionPreset: preset,
      visualStyle: body.visualStyle || "american_comic",
      status: "draft",
      includeCover: 1,
      includeCredits: 1,
      creditsText: body.creditsText || "",
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return NextResponse.json({ issue: created }, { status: 201 });
}

import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { comicExportJobs, comicIssues, comicPages } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { runComicExportJob } from "@/lib/comic/exporter";
import { id as genId } from "@/lib/id";

type ExportFormat = "pdf" | "png_zip" | "jpg_zip" | "full_zip" | "single_png";
type ExportResolution = "digital_standard" | "high_res" | "print_300dpi";

const VALID_FORMATS = new Set<ExportFormat>([
  "pdf",
  "png_zip",
  "jpg_zip",
  "full_zip",
  "single_png",
]);
const VALID_RES = new Set<ExportResolution>([
  "digital_standard",
  "high_res",
  "print_300dpi",
]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const jobs = await db
    .select()
    .from(comicExportJobs)
    .where(and(eq(comicExportJobs.issueId, issueId), eq(comicExportJobs.projectId, projectId)))
    .orderBy(desc(comicExportJobs.createdAt));

  return NextResponse.json({ jobs });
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

  const body = (await request.json().catch(() => ({}))) as {
    format?: string;
    resolutionPreset?: string;
    includeCover?: boolean;
    includeCredits?: boolean;
    creditsText?: string;
    pageId?: string;
    async?: boolean;
  };

  const format: ExportFormat =
    body.format && VALID_FORMATS.has(body.format as ExportFormat)
      ? (body.format as ExportFormat)
      : "pdf";
  const resolutionPreset: ExportResolution =
    body.resolutionPreset && VALID_RES.has(body.resolutionPreset as ExportResolution)
      ? (body.resolutionPreset as ExportResolution)
      : "digital_standard";

  if (typeof body.creditsText === "string") {
    await db
      .update(comicIssues)
      .set({ creditsText: body.creditsText, updatedAt: new Date() })
      .where(eq(comicIssues.id, issueId));
  }

  // Duplicate in-flight export guard
  const inFlight = await db
    .select({ id: comicExportJobs.id, format: comicExportJobs.format })
    .from(comicExportJobs)
    .where(
      and(
        eq(comicExportJobs.issueId, issueId),
        eq(comicExportJobs.format, format),
        inArray(comicExportJobs.status, ["pending", "running"])
      )
    )
    .limit(1);

  if (inFlight.length > 0) {
    return NextResponse.json(
      { error: "An export of this format is already running for this issue.", jobId: inFlight[0].id },
      { status: 409 }
    );
  }

  const pages = await db
    .select({ id: comicPages.id })
    .from(comicPages)
    .where(eq(comicPages.issueId, issueId));
  if (pages.length === 0) {
    return NextResponse.json(
      { error: "Cannot export an issue with zero comic pages." },
      { status: 400 }
    );
  }

  const jobId = genId();
  const now = new Date();
  await db.insert(comicExportJobs).values({
    id: jobId,
    issueId,
    projectId,
    format,
    resolutionPreset,
    includeCover: body.includeCover === false ? 0 : 1,
    includeCredits: body.includeCredits === false ? 0 : 1,
    status: "pending",
    progress: 0,
    totalPages: pages.length,
    completedPages: 0,
    fileUrl: null,
    fileSizeBytes: 0,
    error: null,
    createdAt: now,
    updatedAt: now,
  });

  if (body.async) {
    void runComicExportJob(jobId, body.pageId);
    const [queued] = await db
      .select()
      .from(comicExportJobs)
      .where(eq(comicExportJobs.id, jobId));
    return NextResponse.json({ job: queued }, { status: 202 });
  }

  try {
    const completedJob = await runComicExportJob(jobId, body.pageId);
    const statusCode = completedJob?.status === "failed" ? 500 : 201;
    return NextResponse.json({ job: completedJob }, { status: statusCode });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Export failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

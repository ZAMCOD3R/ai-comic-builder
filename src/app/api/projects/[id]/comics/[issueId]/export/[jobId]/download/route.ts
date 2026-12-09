import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comicExportJobs } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { isSafeUploadPath } from "@/lib/upload-validation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string; jobId: string }> }
) {
  const { id: projectId, issueId, jobId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [job] = await db
    .select()
    .from(comicExportJobs)
    .where(
      and(
        eq(comicExportJobs.id, jobId),
        eq(comicExportJobs.issueId, issueId),
        eq(comicExportJobs.projectId, projectId)
      )
    );
  if (!job || !job.fileUrl) {
    return NextResponse.json({ error: "Export artifact not found" }, { status: 404 });
  }

  if (!isSafeUploadPath(job.fileUrl)) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }

  const absPath = path.resolve(job.fileUrl);
  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: "Export file missing on disk" }, { status: 404 });
  }

  const buffer = fs.readFileSync(absPath);
  const ext = path.extname(absPath).toLowerCase();
  const contentType =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".zip"
        ? "application/zip"
        : ext === ".png"
          ? "image/png"
          : "application/octet-stream";

  const downloadName = path.basename(absPath).replace(/[^a-zA-Z0-9._-]/g, "_");
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buffer.length),
      "Content-Disposition": `attachment; filename="${downloadName}"`,
      "Cache-Control": "no-store",
    },
  });
}

import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comicPages } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { renderSingleComicPageToPng } from "@/lib/comic/exporter";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string; pageId: string }> }
) {
  const { id: projectId, issueId, pageId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [page] = await db
    .select({ id: comicPages.id })
    .from(comicPages)
    .where(and(eq(comicPages.id, pageId), eq(comicPages.issueId, issueId)));
  if (!page) {
    return NextResponse.json({ error: "Comic page not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    resolutionScale?: number;
  };
  const scale =
    typeof body.resolutionScale === "number" && body.resolutionScale > 0 && body.resolutionScale <= 2.5
      ? body.resolutionScale
      : 1;

  try {
    const res = await renderSingleComicPageToPng({
      issueId,
      pageId,
      resolutionScale: scale,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to render comic page";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

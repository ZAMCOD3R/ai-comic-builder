import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comicIssues, comicPages, comicPanels } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { generateComicPanelArtwork } from "@/lib/comic/panel-generator";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    modelConfig?: ModelConfigPayload;
    pageId?: string;
    onlyMissing?: boolean;
  };

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  if (!issue) {
    return NextResponse.json({ error: "Comic issue not found" }, { status: 404 });
  }

  const targetPages = body.pageId
    ? await db
        .select()
        .from(comicPages)
        .where(and(eq(comicPages.id, body.pageId), eq(comicPages.issueId, issueId)))
    : await db
        .select()
        .from(comicPages)
        .where(eq(comicPages.issueId, issueId))
        .orderBy(asc(comicPages.pageNumber));

  const targetPageIds = new Set(targetPages.map((p) => p.id));
  const allPanels = (
    await db
      .select()
      .from(comicPanels)
      .where(eq(comicPanels.issueId, issueId))
      .orderBy(asc(comicPanels.panelOrder))
  ).filter((pn) => {
    if (!targetPageIds.has(pn.pageId)) return false;
    if (body.onlyMissing && pn.activeAssetId) return false;
    return true;
  });

  if (allPanels.length === 0) {
    return NextResponse.json({
      total: 0,
      generated: 0,
      failed: 0,
      results: [],
    });
  }

  // Bounded concurrency worker pool (limit = 2)
  const concurrency = 2;
  const results: Array<{
    panelId: string;
    pageId: string;
    ok: boolean;
    assetId?: string;
    qualityStatus?: string;
    error?: string;
  }> = [];

  let cursor = 0;
  async function worker() {
    while (cursor < allPanels.length) {
      const idx = cursor++;
      const panel = allPanels[idx];
      try {
        const res = await generateComicPanelArtwork({
          projectId,
          issueId,
          pageId: panel.pageId,
          panelId: panel.id,
          modelConfig: body.modelConfig!,
        });
        results.push({
          panelId: panel.id,
          pageId: panel.pageId,
          ok: true,
          assetId: res.asset.id,
          qualityStatus: res.quality.status,
        });
      } catch (err) {
        results.push({
          panelId: panel.id,
          pageId: panel.pageId,
          ok: false,
          error: err instanceof Error ? err.message : "Generation failed",
        });
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, allPanels.length) }, () => worker())
  );

  const generated = results.filter((r) => r.ok).length;
  const failed = results.length - generated;
  const statusCode = generated === 0 && failed > 0 ? 502 : 200;

  return NextResponse.json(
    {
      total: allPanels.length,
      generated,
      failed,
      results,
    },
    { status: statusCode }
  );
}

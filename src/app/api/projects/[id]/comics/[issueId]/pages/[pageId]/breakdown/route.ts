import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characters, comicIssues, comicPages, comicPanels } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { breakdownComicPageWithAI } from "@/lib/comic/planner";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string; pageId: string }> }
) {
  const { id: projectId, issueId, pageId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    modelConfig?: ModelConfigPayload;
  };

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  const [page] = await db
    .select()
    .from(comicPages)
    .where(and(eq(comicPages.id, pageId), eq(comicPages.issueId, issueId)));

  if (!issue || !page) {
    return NextResponse.json({ error: "Page or issue not found" }, { status: 404 });
  }

  const projectChars = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));

  let previousPanelSummary = "";
  if (page.pageNumber > 1) {
    const [prevPage] = await db
      .select()
      .from(comicPages)
      .where(
        and(
          eq(comicPages.issueId, issueId),
          eq(comicPages.pageNumber, page.pageNumber - 1)
        )
      );
    if (prevPage) {
      const prevPanels = await db
        .select()
        .from(comicPanels)
        .where(eq(comicPanels.pageId, prevPage.id))
        .orderBy(asc(comicPanels.panelOrder));
      const lastPn = prevPanels[prevPanels.length - 1];
      if (lastPn) {
        previousPanelSummary = `${lastPn.description} | Continuity: ${lastPn.continuityNotes}`;
      }
    }
  }

  try {
    const ai = resolveAIProvider(body.modelConfig);
    const res = await breakdownComicPageWithAI({
      ai,
      issue,
      page,
      characters: projectChars,
      previousPanelSummary,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Panel breakdown failed";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}

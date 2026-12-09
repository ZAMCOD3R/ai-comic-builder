import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  comicIssues,
  comicPages,
  comicPanelAssets,
  comicPanels,
  comicTextObjects,
} from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { id as genId } from "@/lib/id";
import { getLayoutTemplate } from "@/lib/comic/layouts";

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
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    action?: "add" | "reorder" | "duplicate";
    title?: string;
    purpose?: string;
    beatSummary?: string;
    layoutId?: string;
    pacing?: "slow_emotional" | "balanced" | "fast_action" | "splash" | "spread";
    orderedPageIds?: string[];
    sourcePageId?: string;
  };

  const now = new Date();
  if (body.action === "reorder" && Array.isArray(body.orderedPageIds)) {
    db.transaction((tx) => {
      body.orderedPageIds!.forEach((pid, idx) => {
        tx.update(comicPages)
          .set({ pageNumber: idx + 1, updatedAt: now })
          .where(and(eq(comicPages.id, pid), eq(comicPages.issueId, issueId)))
          .run();
      });
    });
    const reordered = await db
      .select()
      .from(comicPages)
      .where(eq(comicPages.issueId, issueId))
      .orderBy(asc(comicPages.pageNumber));
    return NextResponse.json({ pages: reordered });
  }

  const existingPages = await db
    .select()
    .from(comicPages)
    .where(eq(comicPages.issueId, issueId))
    .orderBy(asc(comicPages.pageNumber));

  if (body.action === "duplicate" && body.sourcePageId) {
    const src = existingPages.find((p) => p.id === body.sourcePageId);
    if (!src) {
      return NextResponse.json({ error: "Source page not found" }, { status: 404 });
    }
    const newPageId = genId();
    const srcPanels = await db
      .select()
      .from(comicPanels)
      .where(eq(comicPanels.pageId, src.id));
    const srcAssets = await db
      .select()
      .from(comicPanelAssets)
      .where(eq(comicPanelAssets.pageId, src.id));
    const srcTexts = await db
      .select()
      .from(comicTextObjects)
      .where(eq(comicTextObjects.pageId, src.id));

    db.transaction((tx) => {
      tx.insert(comicPages)
        .values({
          ...src,
          id: newPageId,
          pageNumber: existingPages.length + 1,
          title: `${src.title} (Copy)`,
          renderedImageUrl: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const pMap = new Map<string, string>();
      for (const pn of srcPanels) {
        const npId = genId();
        pMap.set(pn.id, npId);
        let nextActiveId: string | null = null;
        const copiedAssets = srcAssets
          .filter((a) => a.panelId === pn.id)
          .map((a) => {
            const naId = genId();
            if (a.id === pn.activeAssetId) nextActiveId = naId;
            return { ...a, id: naId, panelId: npId, pageId: newPageId, createdAt: now, updatedAt: now };
          });

        tx.insert(comicPanels)
          .values({
            ...pn,
            id: npId,
            pageId: newPageId,
            activeAssetId: nextActiveId,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        for (const ca of copiedAssets) {
          tx.insert(comicPanelAssets).values(ca).run();
        }
      }

      for (const t of srcTexts) {
        tx.insert(comicTextObjects)
          .values({
            ...t,
            id: genId(),
            panelId: t.panelId ? pMap.get(t.panelId) ?? null : null,
            pageId: newPageId,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
    });

    const [created] = await db.select().from(comicPages).where(eq(comicPages.id, newPageId));
    return NextResponse.json({ page: created }, { status: 201 });
  }

  const nextNum = existingPages.length + 1;
  const tmpl = getLayoutTemplate(body.layoutId || "grid_4");
  const newPageId = genId();

  const [createdPage] = await db
    .insert(comicPages)
    .values({
      id: newPageId,
      issueId,
      projectId,
      pageNumber: nextNum,
      pageType: tmpl.id === "splash_1" ? "splash" : tmpl.id === "spread_6" ? "spread" : "story",
      title: (body.title || `Page ${nextNum}`).trim(),
      purpose: body.purpose || "narrative_progression",
      beatSummary: body.beatSummary || "",
      pacing: body.pacing || "balanced",
      layoutId: tmpl.id,
      gutterPx: 16,
      borderPx: 3,
      backgroundColor: "#ffffff",
      status: "planned",
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return NextResponse.json({ page: createdPage }, { status: 201 });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<{
    pageId: string;
    title: string;
    purpose: string;
    beatSummary: string;
    pacing: "slow_emotional" | "balanced" | "fast_action" | "splash" | "spread";
    layoutId: string;
    gutterPx: number;
    borderPx: number;
    backgroundColor: string;
    status: "planned" | "broken_down" | "generating" | "ready" | "approved";
  }>;

  if (!body.pageId) {
    return NextResponse.json({ error: "pageId is required" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(comicPages)
    .where(
      and(
        eq(comicPages.id, body.pageId),
        eq(comicPages.issueId, issueId),
        eq(comicPages.projectId, projectId)
      )
    );
  if (!existing) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const [updated] = await db
    .update(comicPages)
    .set({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.purpose !== undefined && { purpose: body.purpose }),
      ...(body.beatSummary !== undefined && { beatSummary: body.beatSummary }),
      ...(body.pacing !== undefined && { pacing: body.pacing }),
      ...(body.layoutId !== undefined && { layoutId: getLayoutTemplate(body.layoutId).id }),
      ...(body.gutterPx !== undefined && { gutterPx: Math.max(0, Math.min(48, body.gutterPx)) }),
      ...(body.borderPx !== undefined && { borderPx: Math.max(0, Math.min(12, body.borderPx)) }),
      ...(body.backgroundColor !== undefined && { backgroundColor: body.backgroundColor }),
      ...(body.status !== undefined && { status: body.status }),
      updatedAt: new Date(),
    })
    .where(eq(comicPages.id, existing.id))
    .returning();

  return NextResponse.json({ page: updated });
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
  const pageId = url.searchParams.get("pageId");
  if (!pageId) {
    return NextResponse.json({ error: "pageId is required" }, { status: 400 });
  }

  await db
    .delete(comicPages)
    .where(
      and(
        eq(comicPages.id, pageId),
        eq(comicPages.issueId, issueId),
        eq(comicPages.projectId, projectId)
      )
    );

  // Renumber remaining pages 1..N sequentially
  const remaining = await db
    .select({ id: comicPages.id })
    .from(comicPages)
    .where(eq(comicPages.issueId, issueId))
    .orderBy(asc(comicPages.pageNumber));

  const now = new Date();
  db.transaction((tx) => {
    remaining.forEach((r, idx) => {
      tx.update(comicPages)
        .set({ pageNumber: idx + 1, updatedAt: now })
        .where(eq(comicPages.id, r.id))
        .run();
    });
  });

  return new NextResponse(null, { status: 204 });
}

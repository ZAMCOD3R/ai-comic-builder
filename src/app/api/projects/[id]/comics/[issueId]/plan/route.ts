import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characters, comicIssues, storyFoundations } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { generateComicPagePlan } from "@/lib/comic/planner";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; issueId: string }> }
) {
  const { id: projectId, issueId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    modelConfig?: ModelConfigPayload;
    targetPageCount?: number;
    planNotes?: string;
  };

  const [issue] = await db
    .select()
    .from(comicIssues)
    .where(and(eq(comicIssues.id, issueId), eq(comicIssues.projectId, projectId)));
  if (!issue) {
    return NextResponse.json({ error: "Comic issue not found" }, { status: 404 });
  }

  const storyId = issue.storyVersionId || project.approvedStoryVersionId;
  const [story] = storyId
    ? await db
        .select()
        .from(storyFoundations)
        .where(and(eq(storyFoundations.id, storyId), eq(storyFoundations.projectId, projectId)))
    : await db
        .select()
        .from(storyFoundations)
        .where(
          and(
            eq(storyFoundations.projectId, projectId),
            eq(storyFoundations.status, "approved")
          )
        )
        .orderBy(desc(storyFoundations.versionNum))
        .limit(1);

  if (!story) {
    return NextResponse.json(
      { error: "An approved Story Foundation is required before planning comic pages." },
      { status: 409 }
    );
  }

  const projectChars = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));

  if (
    typeof body.targetPageCount === "number" &&
    body.targetPageCount >= 1 &&
    body.targetPageCount <= 30 &&
    body.targetPageCount !== issue.targetPageCount
  ) {
    await db
      .update(comicIssues)
      .set({ targetPageCount: Math.round(body.targetPageCount), updatedAt: new Date() })
      .where(eq(comicIssues.id, issueId));
  }

  try {
    const ai = resolveAIProvider(body.modelConfig);
    const pages = await generateComicPagePlan({
      ai,
      issue,
      targetPageCount: body.targetPageCount,
      planNotes: body.planNotes,
      story,
      characters: projectChars,
    });
    return NextResponse.json({ pages }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to plan comic pages";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters, projects, storyFoundations } from "@/lib/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { syncTheoryWorkflowState } from "@/lib/theory/workflow";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const project = await assertProjectOwnership(request, projectId);
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as { versionId?: string };
  if (!body.versionId) {
    return NextResponse.json({ error: "versionId is required" }, { status: 400 });
  }

  const [target] = await db
    .select()
    .from(storyFoundations)
    .where(
      and(
        eq(storyFoundations.id, body.versionId),
        eq(storyFoundations.projectId, projectId)
      )
    );

  if (!target) {
    return NextResponse.json({ error: "Story version not found" }, { status: 404 });
  }

  const now = new Date();
  db.transaction((tx) => {
    tx.update(storyFoundations)
      .set({ status: "superseded", updatedAt: now })
      .where(
        and(
          eq(storyFoundations.projectId, projectId),
          eq(storyFoundations.status, "approved"),
          ne(storyFoundations.id, target.id)
        )
      )
      .run();

    tx.update(storyFoundations)
      .set({
        status: "approved",
        editedAfterApproval: 0,
        approvedAt: now,
        updatedAt: now,
      })
      .where(eq(storyFoundations.id, target.id))
      .run();

    tx.update(projects)
      .set({
        approvedStoryVersionId: target.id,
        title: project.title?.trim() || target.title?.trim() || "Untitled Comic",
        updatedAt: now,
      })
      .where(eq(projects.id, projectId))
      .run();

    // If characters already existed from an older approved story, flag out-of-date ones as stale cleanly
    tx.update(characters)
      .set({ isStale: 1 })
      .where(
        and(
          eq(characters.projectId, projectId),
          ne(characters.sourceStoryVersionId, target.id)
        )
      )
      .run();
  });

  const [approved] = await db
    .select()
    .from(storyFoundations)
    .where(eq(storyFoundations.id, target.id));

  const workflow = await syncTheoryWorkflowState(projectId);
  return NextResponse.json({ story: approved, workflow });
}

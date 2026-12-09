import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { storybookDocuments } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { normalizeLanguage } from "@/lib/language";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import { generateEditorialStorybookPlan } from "@/lib/storybook/planner";
import { generateWorldBiblesWithAI } from "@/lib/storybook/world-builder";
import { listStorybookDocuments, loadStorybookBundle } from "@/lib/storybook/repository";
import { runStorybookQualityChecks } from "@/lib/storybook/qc";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const bookId = new URL(request.url).searchParams.get("bookId") || undefined;
  const [bundle, documents] = await Promise.all([
    loadStorybookBundle(projectId, bookId),
    listStorybookDocuments(projectId),
  ]);
  return NextResponse.json({ bundle, documents });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    action?: "plan" | "worlds" | "qc";
    bookId?: string;
    storyVersionId?: string;
    language?: string;
    visualStyle?: string;
    modelConfig?: ModelConfigPayload;
  };
  try {
    if (body.action === "worlds") {
      const worlds = await generateWorldBiblesWithAI({
        ai: resolveAIProvider(body.modelConfig, "world_build"),
        projectId,
        language: body.language,
      });
      return NextResponse.json({ worlds }, { status: 201 });
    }
    if (body.action === "qc") {
      const bundle = await loadStorybookBundle(projectId, body.bookId);
      if (!bundle) return NextResponse.json({ error: "Storybook not found" }, { status: 404 });
      return NextResponse.json({ report: await runStorybookQualityChecks(bundle) });
    }
    const bookId = await generateEditorialStorybookPlan({
      ai: resolveAIProvider(body.modelConfig, "storybook_plan"),
      projectId,
      storyVersionId: body.storyVersionId,
      language: body.language,
      visualStyle: body.visualStyle,
    });
    return NextResponse.json(
      { bookId, bundle: await loadStorybookBundle(projectId, bookId) },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Storybook operation failed" },
      { status: 422 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as Partial<{
    bookId: string;
    title: string;
    subtitle: string;
    coverCaption: string;
    creditsText: string;
    visualStyle: string;
    language: string;
  }>;
  if (!body.bookId) {
    return NextResponse.json({ error: "bookId is required" }, { status: 400 });
  }
  const [updated] = await db
    .update(storybookDocuments)
    .set({
      ...(body.title !== undefined && { title: body.title.trim().slice(0, 180) }),
      ...(body.subtitle !== undefined && { subtitle: body.subtitle.trim().slice(0, 320) }),
      ...(body.coverCaption !== undefined && {
        coverCaption: body.coverCaption.trim().slice(0, 500),
      }),
      ...(body.creditsText !== undefined && { creditsText: body.creditsText.slice(0, 1_500) }),
      ...(body.visualStyle !== undefined && { visualStyle: body.visualStyle.slice(0, 120) }),
      ...(body.language !== undefined && { language: normalizeLanguage(body.language) }),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(storybookDocuments.id, body.bookId),
        eq(storybookDocuments.projectId, projectId)
      )
    )
    .returning();
  if (!updated) return NextResponse.json({ error: "Storybook not found" }, { status: 404 });
  return NextResponse.json({ document: updated });
}

import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { theoryAnalyses, theoryInputs } from "@/lib/db/schema";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { resolveAIProvider, type ModelConfigPayload } from "@/lib/ai/provider-factory";
import {
  applyAcceptedSuggestionsToStory,
  generateCreativeSuggestionsWithAI,
} from "@/lib/storybook/suggestions";
import type { CreativeSuggestionItem } from "@/lib/storybook/types";

async function latestAnalysis(projectId: string) {
  const [analysis] = await db
    .select()
    .from(theoryAnalyses)
    .where(eq(theoryAnalyses.projectId, projectId))
    .orderBy(desc(theoryAnalyses.createdAt))
    .limit(1);
  return analysis;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const analysis = await latestAnalysis(projectId);
  return NextResponse.json({ suggestions: analysis?.creativeSuggestions ?? [] });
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
    action?: "generate" | "apply";
    modelConfig?: ModelConfigPayload;
    qualityMode?: "draft" | "final";
  };
  const [theory] = await db
    .select()
    .from(theoryInputs)
    .where(eq(theoryInputs.projectId, projectId));

  try {
    if (body.action === "apply") {
      const story = await applyAcceptedSuggestionsToStory({
        ai: resolveAIProvider(
          body.modelConfig,
          "narrative_expansion",
          body.qualityMode
        ),
        projectId,
        language: theory?.language,
      });
      return NextResponse.json({ story }, { status: 201 });
    }
    const suggestions = await generateCreativeSuggestionsWithAI({
      ai: resolveAIProvider(
        body.modelConfig,
        "creative_suggestions",
        body.qualityMode
      ),
      projectId,
      language: theory?.language,
    });
    return NextResponse.json({ suggestions }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Suggestion operation failed" },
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
  const body = (await request.json().catch(() => ({}))) as {
    suggestions?: CreativeSuggestionItem[];
  };
  const analysis = await latestAnalysis(projectId);
  if (!analysis) {
    return NextResponse.json({ error: "Analyze the theory first" }, { status: 409 });
  }
  const allowedStatuses = new Set(["pending", "accepted", "rejected", "edited"]);
  const suggestions = Array.isArray(body.suggestions)
    ? body.suggestions.slice(0, 8).map((item) => ({
        id: String(item.id || ""),
        category: item.category,
        title: String(item.title || "").slice(0, 120),
        description: String(item.description || "").slice(0, 2_000),
        rationale: String(item.rationale || "").slice(0, 1_000),
        impactPreview: String(item.impactPreview || "").slice(0, 1_000),
        status: allowedStatuses.has(item.status) ? item.status : "pending",
      }))
    : [];
  await db
    .update(theoryAnalyses)
    .set({ creativeSuggestions: suggestions, updatedAt: new Date() })
    .where(eq(theoryAnalyses.id, analysis.id));
  return NextResponse.json({ suggestions });
}

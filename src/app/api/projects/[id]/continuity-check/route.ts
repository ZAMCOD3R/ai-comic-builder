import { db } from "@/lib/db";
import { shots, storyboardVersions } from "@/lib/db/schema";
import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { checkContinuity } from "@/lib/pipeline/continuity-check";
import { resolveAIProvider } from "@/lib/ai/provider-factory";
import { loadShotLegacyViewsBatch } from "@/lib/shot-asset-utils";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!(await assertProjectOwnership(req, id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    modelConfig?: Parameters<typeof resolveAIProvider>[0];
    episodeId?: string;
    versionId?: string;
  };

  if (!body.modelConfig?.text?.apiKey) {
    return NextResponse.json(
      {
        checked: false,
        status: "could_not_run",
        results: [],
        error: "No text/vision model configured for continuity check",
      },
      { status: 400 }
    );
  }

  let resolvedVersionId = body.versionId;
  if (!resolvedVersionId) {
    const verWhere = body.episodeId
      ? and(eq(storyboardVersions.projectId, id), eq(storyboardVersions.episodeId, body.episodeId))
      : eq(storyboardVersions.projectId, id);
    const [latest] = await db
      .select({ id: storyboardVersions.id })
      .from(storyboardVersions)
      .where(verWhere)
      .orderBy(desc(storyboardVersions.versionNum))
      .limit(1);
    resolvedVersionId = latest?.id;
  }

  const conditions = [eq(shots.projectId, id)];
  if (body.episodeId) conditions.push(eq(shots.episodeId, body.episodeId));
  if (resolvedVersionId) conditions.push(eq(shots.versionId, resolvedVersionId));

  const allShots = await db
    .select()
    .from(shots)
    .where(conditions.length === 1 ? conditions[0] : and(...conditions))
    .orderBy(asc(shots.sequence));

  const legacy = await loadShotLegacyViewsBatch(allShots.map((s) => s.id));

  const shotsWithFrames = allShots
    .map((s) => ({
      sequence: s.sequence,
      firstFrame: legacy.get(s.id)?.firstFrame ?? null,
      lastFrame: legacy.get(s.id)?.lastFrame ?? null,
    }))
    .filter((s) => s.lastFrame && s.firstFrame);

  if (shotsWithFrames.length < 2) {
    return NextResponse.json({
      checked: false,
      status: "could_not_run",
      results: [],
      message: "Need at least 2 shots with both first and last frames",
    });
  }

  const provider = resolveAIProvider(body.modelConfig);

  const results: {
    shotASequence: number;
    shotBSequence: number;
    pass: boolean;
    checked: boolean;
    status: "passed" | "failed" | "could_not_run";
    issues: string[];
    error?: string;
  }[] = [];

  for (let i = 0; i < shotsWithFrames.length - 1; i++) {
    const current = shotsWithFrames[i];
    const next = shotsWithFrames[i + 1];

    if (current.lastFrame && next.firstFrame) {
      const result = await checkContinuity(
        provider,
        current.lastFrame,
        next.firstFrame
      );
      results.push({
        shotASequence: current.sequence,
        shotBSequence: next.sequence,
        pass: result.pass,
        checked: result.checked,
        status: result.status,
        issues: result.issues,
        ...(result.error ? { error: result.error } : {}),
      });
    }
  }

  const anyError = results.some((r) => r.status === "could_not_run");
  const anyFail = results.some((r) => r.status === "failed");
  const overallStatus = anyError ? "could_not_run" : anyFail ? "failed" : "passed";

  return NextResponse.json({
    checked: !anyError,
    status: overallStatus,
    results,
  });
}

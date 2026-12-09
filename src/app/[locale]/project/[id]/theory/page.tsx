"use client";

import { use, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { TheoryNav } from "@/components/theory/theory-nav";
import { TheoryWorkspace } from "@/components/theory/theory-workspace";
import { AlertCircle } from "lucide-react";
import { ComicStudioSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import type {
  TheoryAnalysisPayload,
  TheoryInputRecord,
  WorkflowStatusSummary,
} from "@/lib/theory/types";

interface TheoryApiResponse {
  project: { id: string; title: string };
  workflow: WorkflowStatusSummary;
  theory: TheoryInputRecord | null;
  latestAnalysis: (TheoryAnalysisPayload & { id: string }) | null;
}

export default function ProjectTheoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<TheoryApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/projects/${id}/theory`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load theory workspace");
      }
      const json = (await res.json()) as TheoryApiResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-1">
      <TheoryNav projectId={id} workflow={data?.workflow} />
      <main className="min-w-0 flex-1 bg-[--background] p-4 pb-24 sm:p-6 lg:p-8 lg:pb-12 max-w-6xl">
        {loading ? (
          <ComicStudioSkeleton />
        ) : error || !data ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm text-[--text-muted]">{error || "Load failed"}</p>
            <Button size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : (
          <TheoryWorkspace
            projectId={id}
            initialTitle={data.project.title}
            initialTheory={data.theory}
            initialAnalysis={data.latestAnalysis}
            initialWorkflow={data.workflow}
            onWorkflowUpdate={(wf) =>
              setData((prev) => (prev ? { ...prev, workflow: wf } : prev))
            }
          />
        )}
      </main>
    </div>
  );
}

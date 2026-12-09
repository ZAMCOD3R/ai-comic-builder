"use client";

import { useCallback, useEffect, useState } from "react";
import { use } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { TheoryNav } from "@/components/theory/theory-nav";
import { ComicStudio } from "@/components/comic/comic-studio";
import type { IssueDetailResponse } from "@/components/comic/studio-types";
import type { WorkflowStatusSummary } from "@/lib/theory/types";
import { Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ComicIssueStudioPage({
  params,
}: {
  params: Promise<{ id: string; issueId: string }>;
}) {
  const { id: projectId, issueId } = use(params);
  const [data, setData] = useState<IssueDetailResponse | null>(null);
  const [workflow, setWorkflow] = useState<WorkflowStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [issueRes, theoryRes] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/comics/${issueId}`),
        apiFetch(`/api/projects/${projectId}/theory`),
      ]);
      if (!issueRes.ok) {
        const err = await issueRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load comic issue");
      }
      const json = (await issueRes.json()) as IssueDetailResponse;
      setData(json);
      if (theoryRes.ok) {
        const tj = await theoryRes.json();
        setWorkflow(tj.workflow ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [projectId, issueId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-1">
      <TheoryNav projectId={projectId} workflow={workflow} />
      <main className="flex-1 min-w-0 p-4 lg:p-6 pb-20 lg:pb-8">
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : error || !data ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm text-[--text-muted]">{error || "Load failed"}</p>
            <Button size="sm" variant="outline" onClick={load}>
              Retry
            </Button>
          </div>
        ) : (
          <ComicStudio projectId={projectId} data={data} onRefresh={load} />
        )}
      </main>
    </div>
  );
}

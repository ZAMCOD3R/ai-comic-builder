"use client";

import { useCallback, useEffect, useState } from "react";
import { use } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { TheoryNav } from "@/components/theory/theory-nav";
import { ComicIssuesHub } from "@/components/comic/comic-issues-hub";
import { AlertCircle } from "lucide-react";
import { ComicStudioSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import type { WorkflowStatusSummary } from "@/lib/theory/types";

interface ComicsHubApiResponse {
  project: {
    id: string;
    title: string;
    creationMode?: string | null;
    theoryWorkflowStage?: string | null;
    approvedStoryVersionId?: string | null;
  };
  approvedStories: Array<{
    id: string;
    title: string;
    versionNum: number;
    status: string;
    logline: string;
  }>;
  characters: Array<{
    id: string;
    name: string;
    approvalStatus: string;
    approvedAssetId?: string | null;
    referenceImage?: string | null;
    universeName?: string | null;
    role?: string | null;
  }>;
  issues: Array<{
    id: string;
    title: string;
    seriesTitle: string;
    issueNumber: number;
    targetPageCount: number;
    readingDirection: "ltr" | "rtl";
    dimensionPreset: string;
    pageWidth: number;
    pageHeight: number;
    visualStyle: string;
    status: string;
    planApprovedAt?: string | null;
    pageCount: number;
    panelCount: number;
    completedPanelCount: number;
    latestExport?: {
      id: string;
      format: string;
      status: string;
      fileUrl?: string | null;
    } | null;
  }>;
}

export default function ProjectComicsHubPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<ComicsHubApiResponse | null>(null);
  const [workflow, setWorkflow] = useState<WorkflowStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [comicsRes, theoryRes] = await Promise.all([
        apiFetch(`/api/projects/${id}/comics`),
        apiFetch(`/api/projects/${id}/theory`),
      ]);
      if (!comicsRes.ok) {
        const err = await comicsRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load Comic Studio");
      }
      const comicsJson = (await comicsRes.json()) as ComicsHubApiResponse;
      setData(comicsJson);
      if (theoryRes.ok) {
        const theoryJson = await theoryRes.json();
        setWorkflow(theoryJson.workflow ?? null);
      }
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
      <TheoryNav projectId={id} workflow={workflow} />
      <main className="min-w-0 flex-1 bg-[--background] p-4 pb-24 sm:p-6 lg:p-8 lg:pb-12 max-w-6xl">
        {loading ? (
          <ComicStudioSkeleton />
        ) : error || !data ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm text-[--text-muted]">{error || "Load failed"}</p>
            <Button size="sm" variant="outline" onClick={load}>
              Retry
            </Button>
          </div>
        ) : (
          <ComicIssuesHub
            projectId={id}
            projectTitle={data.project.title}
            approvedStories={data.approvedStories}
            characters={data.characters}
            issues={data.issues}
            workflow={workflow}
            onRefresh={load}
          />
        )}
      </main>
    </div>
  );
}

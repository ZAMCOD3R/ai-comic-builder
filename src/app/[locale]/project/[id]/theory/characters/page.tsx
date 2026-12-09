"use client";

import { use, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { TheoryNav } from "@/components/theory/theory-nav";
import { CharacterStudio } from "@/components/theory/character-studio";
import type { StudioCharacterRow } from "@/components/theory/character-bible-editor";
import { AlertCircle } from "lucide-react";
import { CharacterStudioSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import type { WorkflowStatusSummary } from "@/lib/theory/types";

interface SheetsResponse {
  workflow: WorkflowStatusSummary;
  characters: StudioCharacterRow[];
}

export default function ProjectTheoryCharactersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<SheetsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch(`/api/projects/${id}/characters/sheets`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load Character Studio");
      }
      const json = (await res.json()) as SheetsResponse;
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
      <main className="min-w-0 w-full flex-1 bg-[--background] p-4 pb-24 sm:p-6 lg:p-7 lg:pb-12">
        {loading ? (
          <CharacterStudioSkeleton />
        ) : error || !data ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm text-[--text-muted]">{error || "Load failed"}</p>
            <Button size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : (
          <CharacterStudio
            projectId={id}
            initialCharacters={data.characters}
            initialWorkflow={data.workflow}
            onRefresh={load}
          />
        )}
      </main>
    </div>
  );
}

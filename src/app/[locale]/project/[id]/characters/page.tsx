"use client";

import { useEffect, useState, useMemo, useCallback, use } from "react";
import { useTranslations, useLocale } from "next-intl";
import { ArrowLeft, Loader2, UserPlus, AlertCircle } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";
import { Button } from "@/components/ui/button";
import { CharacterCard } from "@/components/editor/character-card";
import { CharacterRelations } from "@/components/editor/character-relations";
import { CreateCharacterDialog } from "@/components/editor/create-character-dialog";
import { ProjectMoodBoardPanel } from "@/components/editor/environment-panels";
import { useProjectStore } from "@/stores/project-store";
import Link from "next/link";
import { toast } from "sonner";

interface Character {
  id: string;
  projectId: string;
  name: string;
  description: string;
  visualHint: string | null;
  referenceImage: string | null;
  referenceImageHistory: string | null;
  scope: string;
  episodeId: string | null;
  linkedEpisodeIds?: string[];
  heightCm?: number | null;
  bodyType?: string | null;
  performanceStyle?: string | null;
}

interface Episode {
  id: string;
  title: string;
  sequence: number;
}

export default function CharactersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const tc = useTranslations("common");
  const tChar = useTranslations("character");

  const { project } = useProjectStore();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const [chars, eps] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/characters`).then((r) => r.json()),
        apiFetch(`/api/projects/${projectId}/episodes`).then((r) => r.json()),
      ]);
      setCharacters(Array.isArray(chars) ? chars : []);
      setEpisodes(Array.isArray(eps) ? eps : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tc("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [projectId, tc]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const mainCharacters = useMemo(
    () => characters.filter((c) => c.scope === "main"),
    [characters]
  );

  const guestByEpisode = useMemo(() => {
    const map = new Map<string, Character[]>();
    for (const c of characters) {
      if (c.scope !== "guest") continue;
      const epIds = c.linkedEpisodeIds?.length
        ? c.linkedEpisodeIds
        : c.episodeId
          ? [c.episodeId]
          : [];
      for (const epId of epIds) {
        const list = map.get(epId) || [];
        list.push(c);
        map.set(epId, list);
      }
    }
    return map;
  }, [characters]);

  const episodeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ep of episodes) {
      map.set(ep.id, ep.title);
    }
    return map;
  }, [episodes]);

  const guestCount = useMemo(
    () => characters.filter((c) => c.scope === "guest").length,
    [characters]
  );

  async function handlePromote(characterId: string) {
    try {
      await apiFetch(`/api/projects/${projectId}/characters/${characterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "main" }),
      });
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    }
  }

  async function handleDelete(characterId: string, name: string) {
    if (!confirm(tChar("deleteConfirm", { name }))) return;
    try {
      await apiFetch(`/api/projects/${projectId}/characters/${characterId}`, {
        method: "DELETE",
      });
      toast.success(tc("delete"));
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("loadFailed"));
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">{tc("loading")}</p>
        </div>
      </div>
    );
  }

  if (error && characters.length === 0) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[--border-subtle] bg-white p-6 text-center">
          <AlertCircle className="h-6 w-6 text-red-500" />
          <p className="text-sm font-medium text-[--text-primary]">{tc("loadFailed")}</p>
          <p className="text-xs text-[--text-muted]">{error}</p>
          <Button size="sm" onClick={() => fetchData()}>{tc("retry")}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[--surface] p-6 pb-24 lg:pb-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={`/${locale}/project/${projectId}/episodes`}
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/8 transition-colors hover:bg-primary/15"
          >
            <ArrowLeft className="h-5 w-5 text-primary" />
          </Link>
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-[--text-primary]">
              {tChar("management")}
            </h2>
            <p className="text-xs text-[--text-muted]">
              {characters.length} {tChar("countLabel")}
            </p>
          </div>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
          <UserPlus className="h-3.5 w-3.5" />
          {tChar("addCharacter")}
        </Button>
      </div>

      {/* Main Characters Section */}
      <section className="mb-8">
        <div className="mb-4 flex items-center gap-2">
          <h3 className="font-display text-lg font-semibold text-[--text-primary]">
            {tChar("mainSection")}
          </h3>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-100 px-1.5 text-[11px] font-semibold text-blue-700">
            {mainCharacters.length}
          </span>
        </div>
        {mainCharacters.length === 0 ? (
          <div className="flex min-h-[120px] items-center justify-center rounded-2xl border border-dashed border-[--border-subtle] bg-white/50 p-6">
            <p className="text-sm text-[--text-muted]">{tChar("noMain")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 xl:grid-cols-4">
            {mainCharacters.map((char) => (
              <CharacterCard
                key={char.id}
                id={char.id}
                projectId={projectId}
                name={char.name}
                description={char.description}
                visualHint={char.visualHint}
                referenceImage={char.referenceImage}
                referenceImageHistory={char.referenceImageHistory}
                heightCm={char.heightCm}
                bodyType={char.bodyType}
                performanceStyle={char.performanceStyle}
                scope={char.scope}
                onUpdate={fetchData}
                onDelete={() => handleDelete(char.id, char.name)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Character Relations */}
      {characters.length >= 2 && (
        <section className="mb-8">
          <CharacterRelations
            projectId={projectId}
            characters={characters.map((c) => ({ id: c.id, name: c.name }))}
          />
        </section>
      )}

      {/* Guest Characters Section */}
      <section>
        <div className="mb-4 flex items-center gap-2">
          <h3 className="font-display text-lg font-semibold text-[--text-primary]">
            {tChar("guestSection")}
          </h3>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-purple-100 px-1.5 text-[11px] font-semibold text-purple-700">
            {guestCount}
          </span>
        </div>
        {guestCount === 0 ? (
          <div className="flex min-h-[120px] items-center justify-center rounded-2xl border border-dashed border-[--border-subtle] bg-white/50 p-6">
            <p className="text-sm text-[--text-muted]">{tChar("noGuest")}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {episodes
              .filter((ep) => guestByEpisode.has(ep.id))
              .map((ep) => (
                <div key={ep.id}>
                  <h4 className="mb-3 text-sm font-medium text-[--text-secondary]">
                    EP.{String(ep.sequence).padStart(2, "0")} —{" "}
                    {episodeNameMap.get(ep.id)}
                  </h4>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 xl:grid-cols-4">
                    {guestByEpisode.get(ep.id)!.map((char) => (
                      <CharacterCard
                        key={char.id}
                        id={char.id}
                        projectId={projectId}
                        name={char.name}
                        description={char.description}
                        visualHint={char.visualHint}
                        referenceImage={char.referenceImage}
                        referenceImageHistory={char.referenceImageHistory}
                        heightCm={char.heightCm}
                        bodyType={char.bodyType}
                        performanceStyle={char.performanceStyle}
                        scope={char.scope}
                        episodeName={`EP.${String(ep.sequence).padStart(2, "0")} ${ep.title}`}
                        onUpdate={fetchData}
                        onPromote={() => handlePromote(char.id)}
                        onDelete={() => handleDelete(char.id, char.name)}
                      />
                    ))}
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
      {/* Project Mood Board & Color Palette */}
      <div className="mt-8">
        <ProjectMoodBoardPanel
          projectId={projectId}
          initialColorPalette={project?.colorPalette}
        />
      </div>

      <CreateCharacterDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        projectId={projectId}
        episodes={episodes}
        onCreated={fetchData}
      />
    </div>
  );
}

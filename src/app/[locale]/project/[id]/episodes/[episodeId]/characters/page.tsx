"use client";

import { useState, useEffect, useCallback } from "react";
import { useProjectStore } from "@/stores/project-store";
import { useModelStore } from "@/stores/model-store";
import { CharacterCard } from "@/components/editor/character-card";
import { CharacterRelations } from "@/components/editor/character-relations";
import { CreateCharacterDialog } from "@/components/editor/create-character-dialog";
import { EpisodeScenesPanel } from "@/components/editor/environment-panels";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { Users, Sparkles, ImageIcon, Loader2, UserPlus } from "lucide-react";
import { InlineModelPicker } from "@/components/editor/model-selector";
import { apiFetch } from "@/lib/api-fetch";
import { useModelGuard } from "@/hooks/use-model-guard";
import { PromptEditButton } from "@/components/prompt-templates/prompt-edit-button";
import { AgentPicker } from "@/components/agent-picker";
import { toast } from "sonner";

export default function EpisodeCharactersPage() {
  const t = useTranslations();
  const { project, currentEpisodeId, fetchProject } = useProjectStore();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const [extracting, setExtracting] = useState(false);
  const [generatingImages, setGeneratingImages] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [allProjectChars, setAllProjectChars] = useState<Array<{ id: string; name: string }>>([]);
  const [linkCharId, setLinkCharId] = useState("");
  const [linking, setLinking] = useState(false);
  const textGuard = useModelGuard("text");
  const imageGuard = useModelGuard("image");

  const projectId = project?.id;

  const loadAllProjectChars = useCallback(async () => {
    if (!projectId) return;
    try {
      const res = await apiFetch(`/api/projects/${projectId}/characters`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setAllProjectChars(data.map((c: { id: string; name: string }) => ({ id: c.id, name: c.name })));
      }
    } catch {}
  }, [projectId]);

  useEffect(() => {
    void loadAllProjectChars();
  }, [loadAllProjectChars, project?.characters.length]);

  if (!project) return null;

  const hasCharactersWithoutImages = project.characters.some(
    (c) => !c.referenceImage
  );

  const linkedSet = new Set(project.characters.map((c) => c.id));
  const reusableCharacters = allProjectChars.filter((c) => !linkedSet.has(c.id));

  async function handleExtractCharacters() {
    if (!project) return;
    if (!project.script?.trim()) {
      toast.warning(t("character.emptyScriptWarning"));
      return;
    }
    if (!textGuard()) return;
    setExtracting(true);

    try {
      const response = await apiFetch(`/api/projects/${project.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "character_extract",
          modelConfig: getModelConfig(),
          episodeId: useProjectStore.getState().currentEpisodeId,
        }),
      });
      await response.json();
    } catch (err) {
      console.error("Character extract error:", err);
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    }

    setExtracting(false);
    await fetchProject(project.id, useProjectStore.getState().currentEpisodeId!);
  }

  async function handleLinkExisting(charId: string) {
    if (!project || !currentEpisodeId || !charId || linking) return;
    setLinking(true);
    try {
      await apiFetch(`/api/projects/${project.id}/episodes/${currentEpisodeId}/characters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId: charId }),
      });
      setLinkCharId("");
      toast.success(t("common.saved"));
      await fetchProject(project.id, currentEpisodeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.saveFailed"));
    } finally {
      setLinking(false);
    }
  }

  async function handleUnlinkFromEpisode(charId: string) {
    if (!project || !currentEpisodeId) return;
    try {
      await apiFetch(
        `/api/projects/${project.id}/episodes/${currentEpisodeId}/characters?characterId=${encodeURIComponent(charId)}`,
        { method: "DELETE" }
      );
      await fetchProject(project.id, currentEpisodeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.loadFailed"));
    }
  }

  async function handleBatchGenerateImages() {
    if (!project) return;
    if (!imageGuard()) return;
    setGeneratingImages(true);

    try {
      const response = await apiFetch(`/api/projects/${project.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "batch_character_image",
          modelConfig: getModelConfig(),
          episodeId: useProjectStore.getState().currentEpisodeId,
        }),
      });

      const data = await response.json() as { results: Array<{ status: string }> };
      if (data.results?.some((r) => r.status === "error")) {
        toast.warning(t("common.batchPartialFailed"));
      }
    } catch (err) {
      console.error("Batch character image error:", err);
      toast.error(t("common.generationFailed"));
    }

    setGeneratingImages(false);
    fetchProject(project.id, useProjectStore.getState().currentEpisodeId!);
  }

  return (
    <div className="animate-page-in space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
            <Users className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-[--text-primary]">
              {t("project.characters")}
            </h2>
            <p className="text-xs text-[--text-muted]">
              {project.characters.length} {t("character.countLabel")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => setCreateOpen(true)}
            variant="outline"
            size="sm"
            className="gap-1.5"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {t("character.addCharacter")}
          </Button>
          {reusableCharacters.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                value={linkCharId}
                onChange={(e) => {
                  const val = e.target.value;
                  setLinkCharId(val);
                  if (val) void handleLinkExisting(val);
                }}
                disabled={linking}
                aria-label={t("character.reuseCharacter")}
                className="h-8 rounded-lg border border-[--border-subtle] bg-white px-2 text-xs text-[--text-secondary]"
              >
                <option value="">{t("character.reuseCharacter")}...</option>
                {reusableCharacters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
          <AgentPicker projectId={project.id} category="character_extract" />
          <InlineModelPicker capability="text" />
          <Button
            onClick={handleExtractCharacters}
            disabled={extracting}
            variant="default"
            size="sm"
          >
            {extracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {extracting ? t("common.generating") : t("project.extractCharacters")}
          </Button>
          {project.characters.length > 0 && hasCharactersWithoutImages && (
            <>
              <InlineModelPicker capability="image" />
              <Button
                onClick={handleBatchGenerateImages}
                disabled={generatingImages}
                variant="default"
                size="sm"
              >
                {generatingImages ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5" />
                )}
                {generatingImages
                  ? t("common.generating")
                  : t("character.batchGenerateImages")}
              </Button>
            </>
          )}
          <PromptEditButton promptKeys="character_extract" projectId={project.id} />
        </div>
      </div>

      {project.characters.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[--border-subtle] bg-[--surface]/50 py-24">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-accent/10">
            <Users className="h-7 w-7 text-primary" />
          </div>
          <h3 className="font-display text-lg font-semibold text-[--text-primary]">
            {t("project.characters")}
          </h3>
          <p className="mt-2 max-w-sm text-center text-sm text-[--text-secondary]">
            {t("character.noCharacters")}
          </p>
        </div>
      ) : (
        <>
        {project.characters.length >= 2 && (
          <div className="mb-4">
            <CharacterRelations
              projectId={project.id}
              characters={project.characters.map((c) => ({ id: c.id, name: c.name }))}
            />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {project.characters.map((char) => (
            <CharacterCard
              key={char.id}
              id={char.id}
              projectId={project.id}
              name={char.name}
              description={char.description}
              visualHint={char.visualHint ?? null}
              referenceImage={char.referenceImage}
              referenceImageHistory={char.referenceImageHistory}
              heightCm={char.heightCm}
              bodyType={char.bodyType}
              performanceStyle={char.performanceStyle}
              onUpdate={() => fetchProject(project.id, useProjectStore.getState().currentEpisodeId!)}
              batchGenerating={generatingImages}
              scope={char.scope}
              onUnlink={() => void handleUnlinkFromEpisode(char.id)}
              onPromote={
                char.scope === "guest"
                  ? async () => {
                      try {
                        await apiFetch(
                          `/api/projects/${project.id}/characters/${char.id}`,
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ scope: "main", episodeId: null }),
                          }
                        );
                        await fetchProject(project.id, useProjectStore.getState().currentEpisodeId!);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : t("common.saveFailed"));
                      }
                    }
                  : undefined
              }
            />
          ))}
        </div>
        </>
      )}

      {currentEpisodeId && (
        <EpisodeScenesPanel
          projectId={project.id}
          episodeId={currentEpisodeId}
          initialScenes={project.scenes}
          initialColorPalette={project.colorPalette}
          onUpdated={() => fetchProject(project.id, currentEpisodeId)}
        />
      )}

      <CreateCharacterDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        projectId={project.id}
        defaultEpisodeId={currentEpisodeId}
        onCreated={() => {
          if (currentEpisodeId) {
            void fetchProject(project.id, currentEpisodeId);
          }
          void loadAllProjectChars();
        }}
      />
    </div>
  );
}

"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import {
  Palette,
  ImagePlus,
  Trash2,
  Save,
  Loader2,
  ChevronDown,
  ChevronUp,
  Plus,
  ArrowUp,
  ArrowDown,
  Sun,
  Film,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { SceneItem } from "@/stores/project-store";

interface MoodBoardImage {
  id: string;
  projectId: string;
  imageUrl: string;
  annotation: string;
  extractedStyle: string;
}

/**
 * Collapsible project-level Visual Style & Mood Board panel
 * using existing `projects.colorPalette` and `mood_board_images`.
 */
export function ProjectMoodBoardPanel({
  projectId,
  initialColorPalette = "",
}: {
  projectId: string;
  initialColorPalette?: string | null;
}) {
  const t = useTranslations("character");
  const tc = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [colorPalette, setColorPalette] = useState(initialColorPalette || "");
  const [savingPalette, setSavingPalette] = useState(false);
  const [images, setImages] = useState<MoodBoardImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setColorPalette(initialColorPalette || "");
  }, [initialColorPalette]);

  const loadMoodBoard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/mood-board`);
      const data = await res.json();
      setImages(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [projectId, tc]);

  useEffect(() => {
    if (open) {
      void loadMoodBoard();
    }
  }, [open, loadMoodBoard]);

  async function handleSavePalette() {
    setSavingPalette(true);
    try {
      await apiFetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ colorPalette }),
      });
      toast.success(tc("saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    } finally {
      setSavingPalette(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Unsupported image format. Please upload PNG, JPG, or WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image file too large (max 10MB)");
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiFetch(`/api/projects/${projectId}/mood-board/upload`, {
        method: "POST",
        body: form,
      });
      const created = await res.json();
      setImages((prev) => [...prev, created]);
      toast.success(tc("saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("uploadFailed"));
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveAnnotation(item: MoodBoardImage) {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/mood-board/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          annotation: item.annotation,
          extractedStyle: item.extractedStyle,
        }),
      });
      const updated = await res.json();
      setImages((prev) => prev.map((img) => (img.id === updated.id ? updated : img)));
      toast.success(tc("saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    }
  }

  async function handleDeleteImage(imageId: string) {
    try {
      await apiFetch(`/api/projects/${projectId}/mood-board/${imageId}`, {
        method: "DELETE",
      });
      setImages((prev) => prev.filter((img) => img.id !== imageId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("loadFailed"));
    }
  }

  return (
    <section className="rounded-2xl border border-[--border-subtle] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left"
      >
        <div className="flex items-center gap-2.5">
          <Palette className="h-4 w-4 text-primary" />
          <span className="font-display text-sm font-semibold text-[--text-primary]">
            {t("moodBoardTitle")}
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-[--text-muted]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[--text-muted]" />
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-[--border-subtle] p-5">
          {/* Project Color Palette */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[--text-secondary]">
              {t("colorPalette")}:
            </span>
            <Input
              value={colorPalette}
              onChange={(e) => setColorPalette(e.target.value)}
              placeholder="e.g. Cool cyber-blue, neon magenta highlights, deep slate shadows"
              className="h-8 max-w-md flex-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSavePalette}
              disabled={savingPalette}
            >
              {savingPalette ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {tc("save")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="ml-auto"
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
              {t("uploadMoodBoard")}
            </Button>
          </div>

          {/* Mood board grid */}
          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : images.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[--border-subtle] py-6 text-center text-xs text-[--text-muted]">
              {t("noMoodBoard")}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {images.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-xl border border-[--border-subtle] bg-[--surface]/30 p-3"
                >
                  <div className="relative aspect-video overflow-hidden rounded-lg bg-[--surface]">
                    <img
                      src={uploadUrl(item.imageUrl)}
                      alt={item.annotation || "Mood board"}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(item.id)}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-500/85 text-white hover:bg-red-600"
                      title={tc("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Input
                    value={item.annotation}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((img) =>
                          img.id === item.id ? { ...img, annotation: e.target.value } : img
                        )
                      )
                    }
                    placeholder={t("moodAnnotation")}
                    className="h-8 text-xs"
                  />
                  <div className="flex gap-2">
                    <Input
                      value={item.extractedStyle}
                      onChange={(e) =>
                        setImages((prev) =>
                          prev.map((img) =>
                            img.id === item.id ? { ...img, extractedStyle: e.target.value } : img
                          )
                        )
                      }
                      placeholder={t("extractedStyle")}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleSaveAnnotation(item)}
                      title={tc("save")}
                    >
                      <Save className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleUpload}
          />
        </div>
      )}
    </section>
  );
}

/**
 * Collapsible episode-level Scenes, Lighting & Color Palette panel
 * using existing `episodes.colorPalette` and `scenes` table.
 */
export function EpisodeScenesPanel({
  projectId,
  episodeId,
  initialScenes = [],
  initialColorPalette = "",
  onUpdated,
}: {
  projectId: string;
  episodeId: string;
  initialScenes?: SceneItem[];
  initialColorPalette?: string | null;
  onUpdated?: () => void;
}) {
  const t = useTranslations("character");
  const tc = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [scenes, setScenes] = useState<SceneItem[]>(initialScenes);
  const [colorPalette, setColorPalette] = useState(initialColorPalette || "");
  const [savingPalette, setSavingPalette] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newLighting, setNewLighting] = useState("");
  const [newPalette, setNewPalette] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setScenes(initialScenes);
  }, [initialScenes]);

  useEffect(() => {
    setColorPalette(initialColorPalette || "");
  }, [initialColorPalette]);

  async function handleSavePalette() {
    setSavingPalette(true);
    try {
      await apiFetch(`/api/projects/${projectId}/episodes/${episodeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ colorPalette }),
      });
      toast.success(tc("saved"));
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    } finally {
      setSavingPalette(false);
    }
  }

  async function handleAddScene(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/episodes/${episodeId}/scenes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim(),
          lighting: newLighting.trim(),
          colorPalette: newPalette.trim(),
        }),
      });
      const created = await res.json();
      setScenes((prev) => [...prev, created]);
      setNewTitle("");
      setNewDesc("");
      setNewLighting("");
      setNewPalette("");
      toast.success(tc("saved"));
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("createFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveScene(scene: SceneItem) {
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/episodes/${episodeId}/scenes/${scene.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: scene.title,
            description: scene.description,
            lighting: scene.lighting,
            colorPalette: scene.colorPalette,
          }),
        }
      );
      const updated = await res.json();
      setScenes((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      toast.success(tc("saved"));
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    }
  }

  async function handleDeleteScene(sceneId: string) {
    try {
      await apiFetch(
        `/api/projects/${projectId}/episodes/${episodeId}/scenes/${sceneId}`,
        { method: "DELETE" }
      );
      setScenes((prev) => prev.filter((s) => s.id !== sceneId));
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("loadFailed"));
    }
  }

  async function handleMoveScene(idx: number, direction: -1 | 1) {
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= scenes.length) return;
    const reordered = [...scenes];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);
    setScenes(reordered);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/episodes/${episodeId}/scenes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: reordered.map((s) => s.id) }),
      });
      const updated = await res.json();
      if (Array.isArray(updated)) setScenes(updated);
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    }
  }

  return (
    <section className="rounded-2xl border border-[--border-subtle] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left"
      >
        <div className="flex items-center gap-2.5">
          <Film className="h-4 w-4 text-primary" />
          <span className="font-display text-sm font-semibold text-[--text-primary]">
            {t("scenesTitle")} ({scenes.length})
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-[--text-muted]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[--text-muted]" />
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-[--border-subtle] p-5">
          {/* Episode Color Palette */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[--text-secondary]">
              {t("colorPalette")}:
            </span>
            <Input
              value={colorPalette}
              onChange={(e) => setColorPalette(e.target.value)}
              placeholder="e.g. Warm amber dusk, wet asphalt reflections"
              className="h-8 max-w-md flex-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSavePalette}
              disabled={savingPalette}
            >
              {savingPalette ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {tc("save")}
            </Button>
          </div>

          {/* Scenes list */}
          {scenes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[--border-subtle] py-6 text-center text-xs text-[--text-muted]">
              {t("noScenes")}
            </p>
          ) : (
            <div className="space-y-3">
              {scenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  className="space-y-2 rounded-xl border border-[--border-subtle] bg-[--surface]/30 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[--surface] px-2 py-0.5 font-mono text-xs font-semibold text-[--text-secondary]">
                      #{idx + 1}
                    </span>
                    <Input
                      value={scene.title}
                      onChange={(e) =>
                        setScenes((prev) =>
                          prev.map((s) => (s.id === scene.id ? { ...s, title: e.target.value } : s))
                        )
                      }
                      className="h-8 min-w-[180px] flex-1 text-sm font-medium"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      onClick={() => handleMoveScene(idx, -1)}
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === scenes.length - 1}
                      onClick={() => handleMoveScene(idx, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleSaveScene(scene)}
                      title={tc("save")}
                    >
                      <Save className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-red-500 hover:bg-red-50"
                      onClick={() => handleDeleteScene(scene.id)}
                      title={tc("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <Textarea
                    value={scene.description}
                    onChange={(e) =>
                      setScenes((prev) =>
                        prev.map((s) =>
                          s.id === scene.id ? { ...s, description: e.target.value } : s
                        )
                      )
                    }
                    placeholder={t("sceneDesc")}
                    rows={2}
                    className="resize-none text-xs"
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="flex items-center gap-1.5">
                      <Sun className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <Input
                        value={scene.lighting}
                        onChange={(e) =>
                          setScenes((prev) =>
                            prev.map((s) =>
                              s.id === scene.id ? { ...s, lighting: e.target.value } : s
                            )
                          )
                        }
                        placeholder={t("sceneLighting")}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Palette className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <Input
                        value={scene.colorPalette}
                        onChange={(e) =>
                          setScenes((prev) =>
                            prev.map((s) =>
                              s.id === scene.id ? { ...s, colorPalette: e.target.value } : s
                            )
                          )
                        }
                        placeholder={t("colorPalette")}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add new scene */}
          <form onSubmit={handleAddScene} className="space-y-2 border-t border-[--border-subtle] pt-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t("sceneTitle")}
                className="h-8 text-xs"
              />
              <Input
                value={newLighting}
                onChange={(e) => setNewLighting(e.target.value)}
                placeholder={t("sceneLighting")}
                className="h-8 text-xs"
              />
              <Input
                value={newPalette}
                onChange={(e) => setNewPalette(e.target.value)}
                placeholder={t("colorPalette")}
                className="h-8 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <Textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder={t("sceneDesc")}
                rows={2}
                className="flex-1 resize-none text-xs"
              />
              <Button type="submit" size="sm" disabled={!newTitle.trim() || creating}>
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {t("addScene")}
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

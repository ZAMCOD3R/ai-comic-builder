"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "next-intl";
import { uploadUrl } from "@/lib/utils/upload-url";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import { apiFetch } from "@/lib/api-fetch";
import { id as genId } from "@/lib/id";
import { toast } from "sonner";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ImageIcon,
  VideoIcon,
  Sparkles,
  RefreshCw,
  Clock,
  Upload,
  Trash2,
  Plus,
} from "lucide-react";
import {
  type Shot,
  type SceneItem,
  getFirstFrameUrl,
  getLastFrameUrl,
  getSceneRefFrameUrl,
  getKeyframeVideoUrl,
  getReferenceVideoUrl,
  getFirstFramePrompt,
  getLastFramePrompt,
  getAssetHistoryForSlot,
} from "@/stores/project-store";

const TRANSITION_VALUES = [
  "cut",
  "dissolve",
  "fade_in",
  "fade_out",
  "wipeleft",
  "slideright",
  "circleopen",
] as const;

type DrawerShot = Shot;

interface ShotDrawerProps {
  shots: DrawerShot[];
  openShotId: string | null;
  onClose: () => void;
  onShotChange: (id: string) => void;
  onUpdate: () => void;
  projectId: string;
  generationMode: "keyframe" | "reference";
  videoRatio: string;
  selectedVersionId: string | null;
  anyGenerating: boolean;
  scenes?: SceneItem[];
  characters?: Array<{ id: string; name: string }>;
}

export function ShotDrawer({
  shots,
  openShotId,
  onClose,
  onShotChange,
  onUpdate,
  projectId,
  generationMode,
  videoRatio,
  selectedVersionId,
  anyGenerating,
  scenes = [],
  characters = [],
}: ShotDrawerProps) {
  const t = useTranslations();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const textGuard = useModelGuard("text");
  const imageGuard = useModelGuard("image");
  const videoGuard = useModelGuard("video");

  const currentIndex = shots.findIndex((s) => s.id === openShotId);
  const shot = currentIndex >= 0 ? shots[currentIndex] : null;

  // Local edit state
  const [editPrompt, setEditPrompt] = useState("");
  const [editStartFrame, setEditStartFrame] = useState("");
  const [editEndFrame, setEditEndFrame] = useState("");
  const [editMotionScript, setEditMotionScript] = useState("");
  const [editVideoScript, setEditVideoScript] = useState("");
  const [editVideoPrompt, setEditVideoPrompt] = useState("");
  const [editCameraDirection, setEditCameraDirection] = useState("static");
  const [editDuration, setEditDuration] = useState(5);
  const [editSceneId, setEditSceneId] = useState("");
  const [editCompositionGuide, setEditCompositionGuide] = useState("");
  const [editFocalPoint, setEditFocalPoint] = useState("");
  const [editDepthOfField, setEditDepthOfField] = useState("medium");
  const [editTransitionIn, setEditTransitionIn] = useState("cut");
  const [editTransitionOut, setEditTransitionOut] = useState("cut");
  const [editSoundDesign, setEditSoundDesign] = useState("");
  const [editMusicCue, setEditMusicCue] = useState("");
  const [editDialogues, setEditDialogues] = useState<Array<{ characterId: string; characterName: string; text: string }>>([]);

  // Local generating state (independent of page-level anyGenerating)
  const [generatingFrames, setGeneratingFrames] = useState(false);
  const [generatingSceneFrame, setGeneratingSceneFrame] = useState(false);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [generatingPrompt, setGeneratingPrompt] = useState(false);
  const [rewritingText, setRewritingText] = useState(false);
  const [uploadingField, setUploadingField] = useState<"firstFrame" | "lastFrame" | "sceneRefFrame" | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const uploadFieldRef = useRef<"firstFrame" | "lastFrame" | "sceneRefFrame" | null>(null);

  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  // Sync local state when shot changes
  useEffect(() => {
    if (!shot) return;
    setEditPrompt(shot.prompt ?? "");
    setEditStartFrame(
      generationMode === "reference"
        ? (shot.assets?.find((a) => a.type === "reference" && a.isActive === 1)?.prompt ?? "")
        : (getFirstFramePrompt(shot) ?? "")
    );
    setEditEndFrame(getLastFramePrompt(shot) ?? "");
    setEditMotionScript(shot.motionScript ?? "");
    setEditVideoScript(shot.videoScript ?? "");
    setEditVideoPrompt(shot.videoPrompt ?? "");
    setEditCameraDirection(shot.cameraDirection ?? "static");
    setEditDuration(shot.duration ?? 5);
    setEditSceneId(shot.sceneId ?? "");
    setEditCompositionGuide(shot.compositionGuide ?? "");
    setEditFocalPoint(shot.focalPoint ?? "");
    setEditDepthOfField(shot.depthOfField ?? "medium");
    setEditTransitionIn(shot.transitionIn ?? "cut");
    setEditTransitionOut(shot.transitionOut ?? "cut");
    setEditSoundDesign(shot.soundDesign ?? "");
    setEditMusicCue(shot.musicCue ?? "");
    setEditDialogues(
      (shot.dialogues ?? []).map((d) => ({
        characterId: d.characterId,
        characterName: d.characterName,
        text: d.text,
      }))
    );
    setGeneratingFrames(false);
    setGeneratingSceneFrame(false);
    setGeneratingVideo(false);
    setGeneratingPrompt(false);
    setRewritingText(false);
  }, [shot?.id, shot?.prompt, shot?.duration, shot?.sceneId, generationMode]);

  // Escape key to close
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (!shot) return null;

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < shots.length - 1;

  const firstFrameUrl = getFirstFrameUrl(shot);
  const lastFrameUrl = getLastFrameUrl(shot);
  const sceneRefFrameUrl = getSceneRefFrameUrl(shot);
  const firstFrameHistory = getAssetHistoryForSlot(shot, "first_frame", 0);
  const lastFrameHistory = getAssetHistoryForSlot(shot, "last_frame", 0);
  const sceneRefHistory = getAssetHistoryForSlot(shot, "reference", 0);
  const resolvedVideoUrl = generationMode === "reference" ? getReferenceVideoUrl(shot) : getKeyframeVideoUrl(shot);
  const hasFrame = !!(sceneRefFrameUrl || firstFrameUrl || lastFrameUrl);
  const hasFramePair = !!(firstFrameUrl && lastFrameUrl);
  const hasVideoPrompt = !!shot.videoPrompt;
  const hasVideo = !!resolvedVideoUrl;
  const localGenerating = generatingFrames || generatingSceneFrame || generatingVideo || generatingPrompt || rewritingText;

  async function patchShot(fields: Record<string, unknown>) {
    if (!shot) return;
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/shots/${shot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Failed to save shot");
      }
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    }
  }

  async function saveFramePrompt(slot: "first_frame" | "last_frame" | "reference", promptText: string) {
    if (!shot) return;
    try {
      const active = (shot.assets ?? []).filter((a) => a.isActive === 1);
      const existing = active.find((a) => a.type === slot && a.sequenceInType === 0);
      const updated = existing
        ? active.map((a) => (a.id === existing.id ? { ...a, prompt: promptText } : a))
        : [
            ...active,
            {
              id: genId(),
              shotId: shot.id,
              type: slot,
              sequenceInType: 0,
              assetVersion: 1,
              isActive: 1,
              prompt: promptText,
              fileUrl: null,
              status: "pending" as const,
              characters: null,
            },
          ];
      const resp = await apiFetch(`/api/projects/${projectId}/shots/${shot.id}/assets`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: updated.map((a) => ({
            id: a.id,
            type: a.type,
            sequenceInType: a.sequenceInType,
            prompt: a.prompt,
            characters: a.characters ?? null,
            fileUrl: a.fileUrl ?? null,
            status: a.status,
          })),
        }),
      });
      if (!resp.ok) throw new Error(await resp.text());
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save frame prompt");
    }
  }

  async function activateAssetById(assetId: string) {
    if (!shot) return;
    try {
      const resp = await apiFetch(
        `/api/projects/${projectId}/shots/${shot.id}/assets/${assetId}/activate`,
        { method: "POST" }
      );
      if (!resp.ok) throw new Error(await resp.text());
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch asset version");
    }
  }

  function triggerUpload(field: "firstFrame" | "lastFrame" | "sceneRefFrame") {
    uploadFieldRef.current = field;
    uploadInputRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const field = uploadFieldRef.current;
    e.target.value = "";
    if (!file || !field || !shot) return;
    setUploadingField(field);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("field", field);
      const res = await apiFetch(`/api/projects/${projectId}/shots/${shot.id}/upload`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || "Upload failed");
      }
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    } finally {
      setUploadingField(null);
    }
  }

  async function handleDeleteShot() {
    if (!shot) return;
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/shots/${shot.id}`, {
        method: "DELETE",
      });
      if (!resp.ok) throw new Error("Failed to delete shot");
      onClose();
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    }
  }

  async function parseGenerateResponse(resp: Response) {
    const data = (await resp.json().catch(() => ({}))) as {
      error?: string;
      warnings?: string[];
    };
    if (!resp.ok) {
      throw new Error(data.error || t("common.generationFailed"));
    }
    if (Array.isArray(data.warnings) && data.warnings.length > 0) {
      toast.warning(data.warnings.join(" "));
    }
    return data;
  }

  async function handleGenerateFrames() {
    if (!imageGuard()) return;
    setGeneratingFrames(true);
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "single_frame_generate",
          payload: { shotId: shot!.id, ratio: videoRatio, versionId: selectedVersionId },
          modelConfig: getModelConfig(),
        }),
      });
      await parseGenerateResponse(resp);
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    } finally {
      setGeneratingFrames(false);
    }
  }

  async function handleGenerateSceneFrame() {
    if (!imageGuard()) return;
    setGeneratingSceneFrame(true);
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "single_scene_frame",
          payload: { shotId: shot!.id, ratio: videoRatio, versionId: selectedVersionId },
          modelConfig: getModelConfig(),
        }),
      });
      await parseGenerateResponse(resp);
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    } finally {
      setGeneratingSceneFrame(false);
    }
  }

  async function handleGenerateVideoPrompt() {
    if (!textGuard()) return;
    setGeneratingPrompt(true);
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "single_video_prompt",
          payload: { shotId: shot!.id, versionId: selectedVersionId },
          modelConfig: getModelConfig(),
        }),
      });
      await parseGenerateResponse(resp);
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    } finally {
      setGeneratingPrompt(false);
    }
  }

  async function handleGenerateVideo() {
    if (!videoGuard()) return;
    setGeneratingVideo(true);
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: generationMode === "reference" ? "single_reference_video" : "single_video_generate",
          payload: { shotId: shot!.id, ratio: videoRatio, versionId: selectedVersionId },
          modelConfig: getModelConfig(),
        }),
      });
      await parseGenerateResponse(resp);
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    } finally {
      setGeneratingVideo(false);
    }
  }

  async function handleRewriteText() {
    if (!textGuard()) return;
    setRewritingText(true);
    try {
      const resp = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "single_shot_rewrite",
          payload: { shotId: shot!.id },
          modelConfig: getModelConfig(),
        }),
      });
      await parseGenerateResponse(resp);
      onUpdate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.generationFailed"));
    } finally {
      setRewritingText(false);
    }
  }

  const frameAssets = generationMode === "reference"
    ? [{ src: sceneRefFrameUrl, label: t("shot.sceneRefFrame") }]
    : [
        { src: firstFrameUrl, label: t("shot.firstFrame") },
        { src: lastFrameUrl, label: t("shot.lastFrame") },
      ];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed right-0 top-0 z-50 flex h-full w-[560px] max-w-[90vw] flex-col border-l border-[--border-subtle] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-[--border-subtle] px-4 py-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/8 font-mono text-sm font-bold text-primary">
            {shot.sequence}
          </div>
          <p className="flex-1 truncate text-sm font-medium text-[--text-primary]">{shot.prompt}</p>
          <div className="flex items-center gap-1">
            <button
              onClick={handleDeleteShot}
              disabled={localGenerating || anyGenerating}
              title={t("shot.deleteShot")}
              aria-label={t("shot.deleteShot")}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[--text-muted] transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-30"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => hasPrev && onShotChange(shots[currentIndex - 1].id)}
              disabled={!hasPrev || localGenerating}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[--text-muted] transition-colors hover:bg-[--surface] hover:text-[--text-primary] disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => hasNext && onShotChange(shots[currentIndex + 1].id)}
              disabled={!hasNext || localGenerating}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[--text-muted] transition-colors hover:bg-[--surface] hover:text-[--text-primary] disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-[--text-muted] transition-colors hover:bg-[--surface] hover:text-[--text-primary]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <input
          ref={uploadInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">

          {/* Step 1: Text */}
          <section>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[--text-muted]">{t("shot.stepText")}</p>
            <div className="space-y-2">
              {scenes.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[--text-muted] shrink-0">{t("shot.sceneGroup")}:</span>
                  <select
                    value={editSceneId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditSceneId(val);
                      patchShot({ sceneId: val || null });
                    }}
                    className="h-8 flex-1 rounded-xl border border-[--border-subtle] bg-white px-2.5 text-xs outline-none focus:border-primary/50"
                  >
                    <option value="">{t("shot.ungrouped")}</option>
                    {scenes.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.title || `${t("shot.scene")} ${sc.sequence}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <Textarea
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                onBlur={() => patchShot({ prompt: editPrompt })}
                rows={2}
                placeholder={t("shot.prompt")}
              />
              {generationMode === "reference" ? (
                <Textarea
                  value={editStartFrame}
                  onChange={(e) => setEditStartFrame(e.target.value)}
                  onBlur={() => saveFramePrompt("reference", editStartFrame)}
                  rows={2}
                  placeholder={t("shot.sceneFramePrompt")}
                  className="border-violet-200 bg-violet-50/30 text-sm"
                />
              ) : (
                <>
                  <Textarea
                    value={editStartFrame}
                    onChange={(e) => setEditStartFrame(e.target.value)}
                    onBlur={() => saveFramePrompt("first_frame", editStartFrame)}
                    rows={2}
                    placeholder={t("shot.startFrame")}
                    className="border-blue-200 bg-blue-50/30 text-sm"
                  />
                  <Textarea
                    value={editEndFrame}
                    onChange={(e) => setEditEndFrame(e.target.value)}
                    onBlur={() => saveFramePrompt("last_frame", editEndFrame)}
                    rows={2}
                    placeholder={t("shot.endFrame")}
                    className="border-amber-200 bg-amber-50/30 text-sm"
                  />
                </>
              )}
              <Textarea
                value={editMotionScript}
                onChange={(e) => setEditMotionScript(e.target.value)}
                onBlur={() => patchShot({ motionScript: editMotionScript })}
                rows={2}
                placeholder={t("shot.motionScript")}
                className="border-emerald-200 bg-emerald-50/30 text-sm"
              />
              <Textarea
                value={editVideoScript}
                onChange={(e) => setEditVideoScript(e.target.value)}
                onBlur={() => patchShot({ videoScript: editVideoScript || null })}
                rows={2}
                placeholder={t("shot.videoScript")}
                className="text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={editCameraDirection}
                  onChange={(e) => setEditCameraDirection(e.target.value)}
                  onBlur={() => patchShot({ cameraDirection: editCameraDirection })}
                  className="w-full rounded-xl border border-[--border-subtle] bg-white px-3 py-2 text-sm outline-none focus:border-primary/50"
                  placeholder={t("shot.cameraDirection")}
                />
                <input
                  value={editCompositionGuide}
                  onChange={(e) => setEditCompositionGuide(e.target.value)}
                  onBlur={() => patchShot({ compositionGuide: editCompositionGuide })}
                  className="w-full rounded-xl border border-[--border-subtle] bg-white px-3 py-2 text-sm outline-none focus:border-primary/50"
                  placeholder={t("shot.composition")}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={editFocalPoint}
                  onChange={(e) => setEditFocalPoint(e.target.value)}
                  onBlur={() => patchShot({ focalPoint: editFocalPoint })}
                  className="w-full rounded-xl border border-[--border-subtle] bg-white px-3 py-1.5 text-xs outline-none focus:border-primary/50"
                  placeholder={t("shot.focus")}
                />
                <input
                  value={editDepthOfField}
                  onChange={(e) => setEditDepthOfField(e.target.value)}
                  onBlur={() => patchShot({ depthOfField: editDepthOfField })}
                  className="w-full rounded-xl border border-[--border-subtle] bg-white px-3 py-1.5 text-xs outline-none focus:border-primary/50"
                  placeholder={t("shot.dof")}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={editSoundDesign}
                  onChange={(e) => setEditSoundDesign(e.target.value)}
                  onBlur={() => patchShot({ soundDesign: editSoundDesign })}
                  className="w-full rounded-xl border border-[--border-subtle] bg-white px-3 py-1.5 text-xs outline-none focus:border-primary/50"
                  placeholder={t("shot.sfx")}
                />
                <input
                  value={editMusicCue}
                  onChange={(e) => setEditMusicCue(e.target.value)}
                  onBlur={() => patchShot({ musicCue: editMusicCue })}
                  className="w-full rounded-xl border border-[--border-subtle] bg-white px-3 py-1.5 text-xs outline-none focus:border-primary/50"
                  placeholder={t("shot.music")}
                />
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-1 text-xs text-[--text-muted]">
                  <Clock className="h-3 w-3" />
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={editDuration}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const v = Math.min(30, Math.max(1, Math.round(raw)));
                      setEditDuration(v);
                    }}
                    onBlur={() => patchShot({ duration: editDuration })}
                    className="w-12 rounded border border-[--border-subtle] bg-white px-1 py-0.5 text-center text-[11px] font-medium outline-none focus:border-primary/50"
                  />
                  <span className="text-[11px]">s</span>
                </span>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[--text-muted]">{t("shot.transition")}:</span>
                  <select
                    value={editTransitionIn}
                    onChange={(e) => {
                      setEditTransitionIn(e.target.value);
                      patchShot({ transitionIn: e.target.value });
                    }}
                    className="h-7 rounded border border-[--border-subtle] bg-white px-1.5 text-xs outline-none"
                  >
                    {TRANSITION_VALUES.map((v) => (
                      <option key={v} value={v}>{t(`shot.trans_${v}`)}</option>
                    ))}
                  </select>
                  <span className="text-[--text-muted]">&rarr;</span>
                  <select
                    value={editTransitionOut}
                    onChange={(e) => {
                      setEditTransitionOut(e.target.value);
                      patchShot({ transitionOut: e.target.value });
                    }}
                    className="h-7 rounded border border-[--border-subtle] bg-white px-1.5 text-xs outline-none"
                  >
                    {TRANSITION_VALUES.map((v) => (
                      <option key={v} value={v}>{t(`shot.trans_${v}`)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-2 rounded-xl bg-[--surface] p-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[--text-muted]">
                    {t("shot.dialogue")}
                  </p>
                  {characters.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditDialogues((prev) => [
                          ...prev,
                          {
                            characterId: characters[0].id,
                            characterName: characters[0].name,
                            text: "",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      {t("shot.addDialogue")}
                    </button>
                  )}
                </div>
                {editDialogues.length === 0 ? (
                  <p className="text-xs text-[--text-muted]">—</p>
                ) : (
                  <div className="space-y-1.5">
                    {editDialogues.map((d, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        {characters.length > 0 ? (
                          <select
                            value={d.characterId}
                            onChange={(e) => {
                              const nextChar = characters.find((c) => c.id === e.target.value);
                              const nextList = editDialogues.map((item, j) =>
                                j === idx
                                  ? {
                                      ...item,
                                      characterId: e.target.value,
                                      characterName: nextChar?.name ?? item.characterName,
                                    }
                                  : item
                              );
                              setEditDialogues(nextList);
                              patchShot({ dialogues: nextList });
                            }}
                            className="h-7 max-w-[110px] rounded border border-[--border-subtle] bg-white px-1.5 text-xs"
                          >
                            {characters.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-primary shrink-0">{d.characterName}</span>
                        )}
                        <input
                          value={d.text}
                          onChange={(e) =>
                            setEditDialogues((prev) =>
                              prev.map((item, j) => (j === idx ? { ...item, text: e.target.value } : item))
                            )
                          }
                          onBlur={() => patchShot({ dialogues: editDialogues })}
                          placeholder={t("shot.dialoguePlaceholder")}
                          className="h-7 flex-1 rounded border border-[--border-subtle] bg-white px-2 text-xs outline-none focus:border-primary/50"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextList = editDialogues.filter((_, j) => j !== idx);
                            setEditDialogues(nextList);
                            patchShot({ dialogues: nextList });
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded text-[--text-muted] hover:bg-white hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <Button size="xs" variant="outline" onClick={handleRewriteText} disabled={rewritingText || anyGenerating}>
                {rewritingText ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                {rewritingText ? t("common.generating") : t("shot.rewriteText")}
              </Button>
            </div>
          </section>

          {/* Step 2: Frames */}
          <section>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[--text-muted]">
              {generationMode === "reference" ? t("shot.stepSceneFrame") : t("shot.stepFrames")}
            </p>
            <div className="mb-2 flex gap-2">
              {frameAssets.map((asset, i) => {
                const fieldKey =
                  generationMode === "reference"
                    ? "sceneRefFrame"
                    : i === 0
                      ? "firstFrame"
                      : "lastFrame";
                const slotHistory =
                  generationMode === "reference"
                    ? sceneRefHistory
                    : i === 0
                      ? firstFrameHistory
                      : lastFrameHistory;
                const activeHistIdx = slotHistory.findIndex((h) => h.isActive === 1);
                return (
                  <div key={i} className={`space-y-1 ${generationMode === "reference" ? "w-full" : "flex-1"}`}>
                    <div
                      className={`relative overflow-hidden rounded-lg border border-[--border-subtle] bg-[--surface] ${asset.src ? "cursor-pointer hover:opacity-90 transition-opacity" : ""}`}
                      onClick={() => asset.src && setPreviewSrc(uploadUrl(asset.src))}
                    >
                      {uploadingField === fieldKey ? (
                        <div className="flex h-20 items-center justify-center">
                          <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        </div>
                      ) : asset.src ? (
                        <img src={uploadUrl(asset.src)} className="w-full object-contain" alt={asset.label} />
                      ) : (
                        <div className="flex h-16 items-center justify-center">
                          <ImageIcon className="h-4 w-4 text-[--text-muted]" />
                        </div>
                      )}
                      {slotHistory.length > 1 && activeHistIdx >= 0 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const nextIdx = (activeHistIdx - 1 + slotHistory.length) % slotHistory.length;
                              activateAssetById(slotHistory[nextIdx].id);
                            }}
                            className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1 text-white hover:bg-black/70"
                          >
                            <ChevronLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const nextIdx = (activeHistIdx + 1) % slotHistory.length;
                              activateAssetById(slotHistory[nextIdx].id);
                            }}
                            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1 text-white hover:bg-black/70"
                          >
                            <ChevronRight className="h-3 w-3" />
                          </button>
                          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/55 px-1.5 py-0.5 text-[9px] text-white">
                            {activeHistIdx + 1}/{slotHistory.length}
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerUpload(fieldKey)}
                      disabled={uploadingField !== null}
                      className="flex w-full items-center justify-center gap-1 rounded-md border border-[--border-subtle] bg-white py-1 text-[11px] text-[--text-secondary] hover:border-primary/40 hover:text-primary"
                    >
                      <Upload className="h-3 w-3" />
                      {fieldKey === "sceneRefFrame"
                        ? t("shot.uploadSceneFrame")
                        : fieldKey === "firstFrame"
                          ? t("shot.uploadFirstFrame")
                          : t("shot.uploadLastFrame")}
                    </button>
                  </div>
                );
              })}
            </div>
            <Button
              size="xs"
              variant={!hasFrame ? "default" : "outline"}
              onClick={generationMode === "reference" ? handleGenerateSceneFrame : handleGenerateFrames}
              disabled={generatingFrames || generatingSceneFrame || anyGenerating}
            >
              {(generatingFrames || generatingSceneFrame) ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageIcon className="h-3 w-3" />}
              {(generatingFrames || generatingSceneFrame)
                ? t("common.generating")
                : hasFrame ? t("shot.regenerateFrames") : t("project.generateFrames")
              }
            </Button>
          </section>

          {/* Step 3: Video Prompt */}
          <section>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[--text-muted]">{t("shot.stepVideoPrompt")}</p>
            {hasVideoPrompt && (
              <Textarea
                value={editVideoPrompt}
                onChange={(e) => setEditVideoPrompt(e.target.value)}
                onBlur={() => patchShot({ videoPrompt: editVideoPrompt })}
                className="mb-2 min-h-[5rem] resize-none font-mono text-xs leading-relaxed"
              />
            )}
            <Button
              size="xs"
              variant={hasFrame && !hasVideoPrompt ? "default" : "outline"}
              onClick={handleGenerateVideoPrompt}
              disabled={generatingPrompt || !hasFrame || anyGenerating}
            >
              {generatingPrompt ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {generatingPrompt
                ? t("common.generating")
                : hasVideoPrompt ? t("shot.regeneratePrompt") : t("shot.generateVideoPrompt")
              }
            </Button>
          </section>

          {/* Step 4: Video */}
          <section>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[--text-muted]">{t("shot.stepVideo")}</p>
            {hasVideo && (() => {
              const videoSlotType = generationMode === "reference" ? "reference_video" : "keyframe_video";
              const videoHistory = getAssetHistoryForSlot(shot, videoSlotType, 0);
              const activeVidIdx = videoHistory.findIndex((h) => h.isActive === 1);
              return (
                <div
                  className="group relative mb-2 overflow-hidden rounded-xl border border-[--border-subtle] bg-black cursor-pointer"
                  style={{ aspectRatio: "16/9" }}
                  onClick={() => setPreviewSrc(uploadUrl(resolvedVideoUrl!))}
                >
                  <video className="h-full w-full object-contain" src={uploadUrl(resolvedVideoUrl!)} />
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 shadow-lg">
                      <VideoIcon className="h-4 w-4 text-[--text-primary] translate-x-0.5" />
                    </div>
                  </div>
                  {videoHistory.length > 1 && activeVidIdx >= 0 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextIdx = (activeVidIdx - 1 + videoHistory.length) % videoHistory.length;
                          activateAssetById(videoHistory[nextIdx].id);
                        }}
                        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white hover:bg-black/75"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextIdx = (activeVidIdx + 1) % videoHistory.length;
                          activateAssetById(videoHistory[nextIdx].id);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white hover:bg-black/75"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-black/60 px-2 py-0.5 text-[10px] text-white">
                        {activeVidIdx + 1}/{videoHistory.length}
                      </span>
                    </>
                  )}
                </div>
              );
            })()}
            <Button
              size="xs"
              variant={hasVideoPrompt && !hasVideo ? "default" : "outline"}
              onClick={handleGenerateVideo}
              disabled={generatingVideo || (generationMode === "keyframe" && !hasFramePair) || anyGenerating}
            >
              {generatingVideo ? <Loader2 className="h-3 w-3 animate-spin" /> : <VideoIcon className="h-3 w-3" />}
              {generatingVideo
                ? t("common.generating")
                : hasVideo ? t("shot.regenerateVideo") : t("project.generateVideo")
              }
            </Button>
          </section>

        </div>
      </div>

      {/* Preview lightbox */}
      {previewSrc && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setPreviewSrc(null)}
        >
          <div className="relative max-h-[90vh] max-w-[90vw]" onClick={(e) => e.stopPropagation()}>
            {previewSrc.match(/\.(mp4|webm|mov)/) ? (
              <video src={previewSrc} controls autoPlay className="max-h-[85vh] rounded-xl" />
            ) : (
              <img src={previewSrc} alt="Preview" className="max-h-[85vh] rounded-xl" />
            )}
            <button
              onClick={() => setPreviewSrc(null)}
              className="absolute -right-3 -top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-sm font-bold shadow-lg hover:scale-110 transition-transform"
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </>
  );
}

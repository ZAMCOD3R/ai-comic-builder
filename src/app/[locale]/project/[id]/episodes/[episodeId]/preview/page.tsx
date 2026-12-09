"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  getFirstFrameUrl,
  getKeyframeVideoUrl,
  getReferenceVideoUrl,
  getSceneRefFrameUrl,
  useProjectStore,
} from "@/stores/project-store";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { uploadUrl } from "@/lib/utils/upload-url";
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Monitor,
  Music,
  Play,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api-fetch";
import { toast } from "sonner";

type PreviewMode = "keyframe" | "reference";

interface AssemblyTask {
  id: string;
  status: "pending" | "running" | "completed" | "failed";
  result?: {
    videoPath?: string;
    srtPath?: string;
    subtitleBurned?: boolean;
    warnings?: string[];
  } | null;
  error?: string | null;
}

const TASK_POLL_INTERVAL_MS = 1_000;
const TASK_TIMEOUT_MS = 15 * 60 * 1_000;

function delay(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export default function EpisodePreviewPage() {
  const t = useTranslations();
  const { project, fetchProject } = useProjectStore();
  const searchParams = useSearchParams();
  const params = useParams<{ id: string; episodeId: string }>();
  const versionId = searchParams.get("versionId") ?? undefined;
  const projectId = params.id;
  const episodeId = params.episodeId;
  const bgmInputRef = useRef<HTMLInputElement>(null);

  const [assembling, setAssembling] = useState(false);
  const [selectedShot, setSelectedShot] = useState(0);
  const [modeOverride, setModeOverride] = useState<PreviewMode | null>(null);
  const [checkedMedia, setCheckedMedia] = useState<{
    url: string | null;
    videoValid: boolean;
    srtValid: boolean;
  }>({ url: null, videoValid: false, srtValid: false });
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.3);
  const [titleEnabled, setTitleEnabled] = useState(false);
  const [titleText, setTitleText] = useState("");
  const [creditsEnabled, setCreditsEnabled] = useState(false);
  const [creditsText, setCreditsText] = useState("");
  const [uploadingBgm, setUploadingBgm] = useState(false);

  useEffect(() => {
    void fetchProject(projectId, episodeId, versionId);
  }, [episodeId, fetchProject, projectId, versionId]);

  const finalVideoUrl = project?.finalVideoUrl ?? null;
  const generationMode = project?.generationMode ?? "keyframe";
  const previewMode = modeOverride ?? generationMode;
  const finalSrtPath = finalVideoUrl?.replace(/\.mp4$/i, ".srt") ?? null;

  useEffect(() => {
    if (!finalVideoUrl) return;
    let active = true;
    Promise.all([
      fetch(uploadUrl(finalVideoUrl), { method: "HEAD" }),
      finalSrtPath
        ? fetch(uploadUrl(finalSrtPath), { method: "HEAD" })
        : Promise.resolve(null),
    ])
      .then(([videoResponse, srtResponse]) => {
        if (!active) return;
        setCheckedMedia({
          url: finalVideoUrl,
          videoValid: videoResponse.ok,
          srtValid: Boolean(srtResponse?.ok),
        });
      })
      .catch(() => {
        if (!active) return;
        setCheckedMedia({
          url: finalVideoUrl,
          videoValid: false,
          srtValid: false,
        });
      });
    return () => {
      active = false;
    };
  }, [finalSrtPath, finalVideoUrl]);

  if (!project) return null;

  const getVideoUrl = (shot: (typeof project.shots)[number]) =>
    previewMode === "reference"
      ? getReferenceVideoUrl(shot)
      : getKeyframeVideoUrl(shot);
  const getThumbnail = (shot: (typeof project.shots)[number]) =>
    previewMode === "reference"
      ? getSceneRefFrameUrl(shot)
      : getFirstFrameUrl(shot);

  const shotsWithVideo = project.shots.filter((shot) => getVideoUrl(shot));
  const missingShots = project.shots.filter((shot) => !getVideoUrl(shot));
  const allShotsHaveVideo =
    project.shots.length > 0 && missingShots.length === 0;
  const completedVideos = shotsWithVideo.length;
  const currentShot = shotsWithVideo[selectedShot];
  const hasValidVideo =
    finalVideoUrl &&
    checkedMedia.url === finalVideoUrl &&
    checkedMedia.videoValid;
  const hasValidSrt =
    finalSrtPath &&
    checkedMedia.url === finalVideoUrl &&
    checkedMedia.srtValid;
  const hasKeyframeVideos = project.shots.some((shot) =>
    getKeyframeVideoUrl(shot)
  );
  const hasReferenceVideos = project.shots.some((shot) =>
    getReferenceVideoUrl(shot)
  );

  async function pollTask(taskId: string): Promise<AssemblyTask> {
    const deadline = Date.now() + TASK_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const response = await apiFetch(`/api/tasks/${taskId}`);
      const task = (await response.json()) as AssemblyTask & { error?: string };
      if (!response.ok) {
        throw new Error(task.error || "Failed to read export status");
      }
      if (task.status === "completed") return task;
      if (task.status === "failed") {
        throw new Error(task.error || t("project.exportFailed"));
      }
      await delay(TASK_POLL_INTERVAL_MS);
    }
    throw new Error(t("project.exportTimedOut"));
  }

  async function handleAssemble() {
    if (!allShotsHaveVideo || assembling) return;
    setAssembling(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "video_assemble",
          episodeId,
          payload: {
            async: true,
            versionId,
            generationMode: previewMode,
            burnSubtitles,
            bgmVolume,
            titleCard: {
              enabled: titleEnabled,
              text: titleText.trim() || undefined,
              duration: 3,
            },
            creditsCard: {
              enabled: creditsEnabled,
              text: creditsText.trim() || undefined,
              duration: 2,
            },
          },
        }),
      });
      const data = (await response.json()) as {
        id?: string;
        taskId?: string;
        error?: string;
        details?: {
          missingShots?: Array<{ sequence: number }>;
        };
      };
      const taskId = data.id || data.taskId;
      if (!response.ok && !(response.status === 409 && taskId)) {
        const missing = data.details?.missingShots
          ?.map((shot) => shot.sequence)
          .join(", ");
        throw new Error(
          missing ? `${data.error} ${missing}` : data.error || t("project.exportFailed")
        );
      }
      if (!taskId) {
        throw new Error(t("project.exportFailed"));
      }

      toast.info(t("project.exportQueued"));
      const completedTask = await pollTask(taskId);
      const warnings = completedTask.result?.warnings ?? [];
      if (warnings.length > 0) {
        toast.warning(warnings[0]);
      } else {
        toast.success(t("common.generationCompleted"));
      }
      await fetchProject(projectId, episodeId, versionId);
    } catch (error) {
      console.error("Video assemble error:", error);
      toast.error(
        error instanceof Error ? error.message : t("project.exportFailed")
      );
    } finally {
      setAssembling(false);
    }
  }

  async function handleBgmUpload(file: File) {
    setUploadingBgm(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("episodeId", episodeId);
      const response = await apiFetch(`/api/projects/${projectId}/bgm`, {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || t("project.bgmUploadFailed"));
      }
      await fetchProject(projectId, episodeId, versionId);
      toast.success(t("project.bgmUploaded"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("project.bgmUploadFailed")
      );
    } finally {
      setUploadingBgm(false);
      if (bgmInputRef.current) bgmInputRef.current.value = "";
    }
  }

  async function handleRemoveBgm() {
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/bgm?episodeId=${encodeURIComponent(episodeId)}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        throw new Error(t("project.bgmRemoveFailed"));
      }
      await fetchProject(projectId, episodeId, versionId);
      toast.success(t("project.bgmRemoved"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("project.bgmRemoveFailed")
      );
    }
  }

  function downloadFile(filePath: string, filename: string) {
    const anchor = document.createElement("a");
    anchor.href = uploadUrl(filePath);
    anchor.download = filename;
    anchor.click();
  }

  function handleModeSwitch(mode: PreviewMode) {
    setModeOverride(mode);
    setSelectedShot(0);
  }

  return (
    <div className="animate-page-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
            <Monitor className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-[--text-primary]">
              {t("project.preview")}
            </h2>
            <p className="text-xs text-[--text-muted]">
              {t("project.shotsCompleted", {
                completed: completedVideos,
                total: project.shots.length,
              })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasValidSrt && finalSrtPath && (
            <Button
              onClick={() =>
                downloadFile(
                  finalSrtPath,
                  `${project.title || "video"}-subtitles.srt`
                )
              }
              size="sm"
              variant="outline"
            >
              <Captions className="h-3.5 w-3.5" />
              {t("project.downloadSubtitles")}
            </Button>
          )}
          {hasValidVideo && finalVideoUrl && (
            <Button
              onClick={() =>
                downloadFile(
                  finalVideoUrl,
                  `${project.title || "video"}-final.mp4`
                )
              }
              size="sm"
              variant="outline"
              className="border-emerald-300 text-emerald-700 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              {t("project.downloadVideo")}
            </Button>
          )}
          <Button
            onClick={handleAssemble}
            disabled={assembling || !allShotsHaveVideo}
            size="sm"
          >
            {assembling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {assembling ? t("project.exportRunning") : t("project.assembleVideo")}
          </Button>
        </div>
      </div>

      {project.shots.length > 0 && (
        <div className="flex w-fit items-center gap-1 rounded-xl border border-[--border-subtle] bg-[--surface] p-1">
          <button
            onClick={() => handleModeSwitch("keyframe")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150",
              previewMode === "keyframe"
                ? "bg-white text-primary shadow ring-1 ring-primary/20"
                : "text-[--text-muted] hover:bg-white/60 hover:text-[--text-secondary]"
            )}
          >
            {t("project.generationModeKeyframe")}
            {hasKeyframeVideos ? " ✓" : ""}
          </button>
          <button
            onClick={() => handleModeSwitch("reference")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150",
              previewMode === "reference"
                ? "bg-white text-primary shadow ring-1 ring-primary/20"
                : "text-[--text-muted] hover:bg-white/60 hover:text-[--text-secondary]"
            )}
          >
            {t("project.generationModeReference")}
            {hasReferenceVideos ? " ✓" : ""}
          </button>
        </div>
      )}

      {!allShotsHaveVideo && project.shots.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("project.incompleteExport", {
            shots: missingShots.map((shot) => shot.sequence).join(", "),
          })}
        </div>
      )}

      <div className="grid gap-4 rounded-2xl border border-[--border-subtle] bg-[--surface] p-4 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-[--text-primary]">
            {t("project.exportOptions")}
          </p>
          <label className="flex items-center gap-2 text-sm text-[--text-secondary]">
            <input
              type="checkbox"
              checked={burnSubtitles}
              onChange={(event) => setBurnSubtitles(event.target.checked)}
            />
            <Captions className="h-4 w-4" />
            {t("project.burnSubtitles")}
          </label>
          <label className="flex items-center gap-2 text-sm text-[--text-secondary]">
            <input
              type="checkbox"
              checked={titleEnabled}
              onChange={(event) => setTitleEnabled(event.target.checked)}
            />
            {t("project.titleCard")}
          </label>
          {titleEnabled && (
            <input
              value={titleText}
              onChange={(event) => setTitleText(event.target.value)}
              placeholder={project.title}
              className="w-full rounded-lg border border-[--border-subtle] bg-white px-3 py-2 text-sm"
            />
          )}
          <label className="flex items-center gap-2 text-sm text-[--text-secondary]">
            <input
              type="checkbox"
              checked={creditsEnabled}
              onChange={(event) => setCreditsEnabled(event.target.checked)}
            />
            {t("project.creditsCard")}
          </label>
          {creditsEnabled && (
            <input
              value={creditsText}
              onChange={(event) => setCreditsText(event.target.value)}
              placeholder={t("project.creditsPlaceholder")}
              className="w-full rounded-lg border border-[--border-subtle] bg-white px-3 py-2 text-sm"
            />
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-[--text-primary]">
              <Music className="h-4 w-4" />
              {t("project.backgroundMusic")}
            </p>
            <div className="flex gap-2">
              <input
                ref={bgmInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleBgmUpload(file);
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingBgm}
                onClick={() => bgmInputRef.current?.click()}
              >
                {uploadingBgm ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {t("project.uploadBgm")}
              </Button>
              {project.bgmUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleRemoveBgm()}
                >
                  <X className="h-3.5 w-3.5" />
                  {t("project.removeBgm")}
                </Button>
              )}
            </div>
          </div>
          {project.bgmUrl && (
            <p className="truncate text-xs text-[--text-muted]">
              {project.bgmUrl.split("/").pop()}
            </p>
          )}
          <label className="block text-xs text-[--text-muted]">
            {t("project.bgmVolume")} {Math.round(bgmVolume * 100)}%
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={bgmVolume}
              onChange={(event) => setBgmVolume(Number(event.target.value))}
              className="mt-2 w-full"
            />
          </label>
        </div>
      </div>

      {hasValidVideo && finalVideoUrl && (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-black shadow-2xl shadow-black/40">
            <video
              key={finalVideoUrl}
              controls
              autoPlay
              className="aspect-video w-full"
              src={uploadUrl(finalVideoUrl)}
            />
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5">
            <span className="text-sm font-medium text-emerald-700">
              {t("project.finalVideo")}
            </span>
            <span className="text-xs text-emerald-600/70">
              {t("project.finalVideoHint")}
            </span>
          </div>
        </div>
      )}

      {shotsWithVideo.length > 0 && currentShot ? (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[--border-subtle] bg-black shadow-2xl shadow-black/40">
            <video
              key={currentShot.id + previewMode}
              controls
              autoPlay={!hasValidVideo}
              className="aspect-video w-full"
              src={uploadUrl(getVideoUrl(currentShot)!)}
            />
          </div>
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => setSelectedShot(Math.max(0, selectedShot - 1))}
              disabled={selectedShot === 0}
              aria-label="Previous shot"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[--text-muted] transition-all hover:bg-[--surface-hover] hover:text-[--text-primary] disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono text-sm font-medium text-[--text-secondary]">
              {selectedShot + 1} / {shotsWithVideo.length}
            </span>
            <button
              onClick={() =>
                setSelectedShot(
                  Math.min(shotsWithVideo.length - 1, selectedShot + 1)
                )
              }
              disabled={selectedShot === shotsWithVideo.length - 1}
              aria-label="Next shot"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[--text-muted] transition-all hover:bg-[--surface-hover] hover:text-[--text-primary] disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {shotsWithVideo.map((shot, index) => {
              const thumbnail = getThumbnail(shot);
              return (
                <button
                  key={shot.id}
                  onClick={() => setSelectedShot(index)}
                  className={cn(
                    "flex-shrink-0 overflow-hidden rounded-xl border-2 transition-all duration-200",
                    index === selectedShot
                      ? "scale-[1.03] border-primary shadow-lg shadow-primary/20"
                      : "border-[--border-subtle] opacity-70 hover:border-[--border-hover] hover:opacity-100"
                  )}
                >
                  <div className="relative h-14 w-22">
                    {thumbnail ? (
                      <img
                        src={uploadUrl(thumbnail)}
                        alt={`Shot ${shot.sequence}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[--surface]">
                        <Play className="h-3 w-3 text-[--text-muted]" />
                      </div>
                    )}
                    <span className="absolute bottom-1 left-1 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white backdrop-blur-sm">
                      {shot.sequence}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[--border-subtle] bg-[--surface]/50 py-24">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-accent/10">
            <Play className="h-7 w-7 text-primary" />
          </div>
          <p className="max-w-sm text-center text-sm text-[--text-secondary]">
            {t("shot.noShots")}
          </p>
        </div>
      )}
    </div>
  );
}

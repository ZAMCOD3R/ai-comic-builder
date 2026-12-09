"use client";

import { useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import { buildComicCoverSvg } from "@/lib/comic/svg-renderer";
import type { ComicCoverDTO, ComicCoverTypography } from "@/lib/comic/types";
import type { ComicIssueDTO, StudioCharacterRow } from "./studio-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Sparkles, Upload, Save } from "lucide-react";

interface ComicCoverStudioProps {
  projectId: string;
  issue: ComicIssueDTO;
  covers: ComicCoverDTO[];
  characters: StudioCharacterRow[];
  onRefresh: () => Promise<void> | void;
}

export function ComicCoverStudio({
  projectId,
  issue,
  covers,
  characters,
  onRefresh,
}: ComicCoverStudioProps) {
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const imageGuard = useModelGuard("image");
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const activeCover =
    covers.find((c) => c.isActive === 1) ?? covers[0] ?? null;

  const [titleText, setTitleText] = useState(activeCover?.titleText || issue.title);
  const [subtitleText, setSubtitleText] = useState(
    activeCover?.subtitleText || issue.subtitle || ""
  );
  const [issueBadgeText, setIssueBadgeText] = useState(
    activeCover?.issueBadgeText || `#${issue.issueNumber}`
  );
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>(
    activeCover?.characterIds?.length
      ? activeCover.characterIds
      : characters.slice(0, 2).map((c) => c.id)
  );
  const [customPrompt, setCustomPrompt] = useState(activeCover?.prompt || "");
  const [typography, setTypography] = useState<ComicCoverTypography>(
    activeCover?.typographyJson || {
      fontStyle: "impact_bold",
      titleColor: "#ffffff",
      accentColor: "#ef4444",
      layout: "top_banner",
    }
  );
  const [busy, setBusy] = useState(false);

  const liveSvg = useMemo(() => {
    return buildComicCoverSvg({
      titleText,
      subtitleText,
      issueBadgeText,
      artworkHref: activeCover?.artworkUrl ? uploadUrl(activeCover.artworkUrl) : null,
      typography,
      pageWidth: issue.pageWidth,
      pageHeight: issue.pageHeight,
    });
  }, [
    titleText,
    subtitleText,
    issueBadgeText,
    activeCover?.artworkUrl,
    typography,
    issue.pageWidth,
    issue.pageHeight,
  ]);

  function toggleCharacter(id: string) {
    setSelectedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleGenerateCover() {
    if (!imageGuard()) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/cover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelConfig: getModelConfig(),
          titleText,
          subtitleText,
          issueBadgeText,
          characterIds: selectedCharIds,
          customPrompt: customPrompt.trim() || undefined,
          typography,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cover generation failed");
      toast.success(`Generated cover v${json.cover.versionNum}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cover generation failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadCover(file: File) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("titleText", titleText);
      fd.append("subtitleText", subtitleText);
      fd.append("issueBadgeText", issueBadgeText);
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/cover`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      toast.success(`Uploaded custom cover v${json.cover.versionNum}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTypography(approve?: boolean) {
    if (!activeCover) {
      toast.error("Generate or upload cover artwork first.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/cover`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coverId: activeCover.id,
          titleText,
          subtitleText,
          issueBadgeText,
          characterIds: selectedCharIds,
          typography,
          ...(typeof approve === "boolean" ? { approve } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      toast.success(approve ? "Cover approved for issue export!" : "Cover typography saved");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateVersion(coverId: string) {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/cover`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activateCoverId: coverId }),
      });
      if (!res.ok) throw new Error("Failed to switch cover version");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Switch failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Live SVG Cover Preview */}
      <div className="lg:col-span-6 flex flex-col items-center rounded-2xl border border-[--border-subtle] bg-slate-100 p-5">
        <div
          className="w-full max-w-[440px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg [&_svg]:h-auto [&_svg]:w-full"
          dangerouslySetInnerHTML={{ __html: liveSvg }}
        />
      </div>

      {/* Controls */}
      <div className="lg:col-span-6 space-y-5">
        <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[--text-primary]">
              Cover Masthead & Artwork
            </h2>
            {activeCover?.isApproved === 1 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approved Cover
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Masthead Title</label>
              <Input value={titleText} onChange={(e) => setTitleText(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Badge</label>
              <Input
                value={issueBadgeText}
                onChange={(e) => setIssueBadgeText(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Subtitle / Tagline</label>
            <Input
              value={subtitleText}
              onChange={(e) => setSubtitleText(e.target.value)}
              placeholder="e.g., MULTIVERSE COLLISION"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Font Style</label>
              <select
                value={typography.fontStyle || "impact_bold"}
                onChange={(e) =>
                  setTypography((t) => ({
                    ...t,
                    fontStyle: e.target.value as ComicCoverTypography["fontStyle"],
                  }))
                }
                className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2 text-xs"
              >
                <option value="impact_bold">Impact Bold</option>
                <option value="classic_serif">Classic Serif</option>
                <option value="cyber_sans">Modern Sans</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Masthead Layout</label>
              <select
                value={typography.layout || "top_banner"}
                onChange={(e) =>
                  setTypography((t) => ({
                    ...t,
                    layout: e.target.value as ComicCoverTypography["layout"],
                  }))
                }
                className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2 text-xs"
              >
                <option value="top_banner">Top Banner</option>
                <option value="cinematic_center">Center Poster</option>
                <option value="bottom_dramatic">Bottom Dramatic</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Title Color</label>
              <input
                type="color"
                value={typography.titleColor || "#ffffff"}
                onChange={(e) =>
                  setTypography((t) => ({ ...t, titleColor: e.target.value }))
                }
                className="h-9 w-full cursor-pointer rounded-lg border border-[--border-subtle] p-1"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Accent Color</label>
              <input
                type="color"
                value={typography.accentColor || "#ef4444"}
                onChange={(e) =>
                  setTypography((t) => ({ ...t, accentColor: e.target.value }))
                }
                className="h-9 w-full cursor-pointer rounded-lg border border-[--border-subtle] p-1"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Featured Approved Characters
            </label>
            <div className="flex flex-wrap gap-1.5">
              {characters.map((ch) => {
                const active = selectedCharIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleCharacter(ch.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-[--border-subtle] text-[--text-muted] hover:bg-[--surface]"
                    }`}
                  >
                    {ch.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Cover Illustration Prompt (optional override)
            </label>
            <textarea
              rows={2}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Leave blank to auto-compose from title + featured character sheets"
              className="w-full rounded-lg border border-[--border-subtle] px-3 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={handleGenerateCover} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-1.5 h-4 w-4" />
              )}
              Generate Cover Artwork
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => uploadRef.current?.click()}
            >
              <Upload className="mr-1.5 h-4 w-4" />
              Upload Cover Image
            </Button>
            <input
              ref={uploadRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadCover(f);
                e.target.value = "";
              }}
            />
            {activeCover && (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => handleSaveTypography()}
                >
                  <Save className="mr-1.5 h-4 w-4" />
                  Save Masthead
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => handleSaveTypography(true)}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4 text-emerald-600" />
                  Approve Cover
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Version History */}
        {covers.length > 0 && (
          <div className="rounded-2xl border border-[--border-subtle] bg-white p-4 shadow-sm space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">
              Cover Versions ({covers.length})
            </h3>
            <div className="space-y-2">
              {covers.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    c.isActive === 1
                      ? "border-primary bg-primary/5"
                      : "border-[--border-subtle]"
                  }`}
                >
                  <div>
                    <span className="font-bold">v{c.versionNum}</span> · {c.sourceType}
                    {c.isApproved === 1 && (
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Approved
                      </span>
                    )}
                  </div>
                  {c.isActive !== 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleActivateVersion(c.id)}
                    >
                      Activate
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

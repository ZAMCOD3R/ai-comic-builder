"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import type { ComicPageDTO } from "@/lib/comic/types";
import type { ComicExportJobDTO, ComicIssueDTO } from "./studio-types";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Loader2,
  XCircle,
} from "lucide-react";

interface ComicExportPanelProps {
  projectId: string;
  issue: ComicIssueDTO;
  pages: ComicPageDTO[];
  exportJobs: ComicExportJobDTO[];
  onRefresh: () => Promise<void> | void;
}

const FORMAT_OPTIONS = [
  {
    id: "pdf",
    label: "Complete Comic Book (PDF)",
    desc: "Multi-page edge-to-edge comic PDF ready for any PDF reader.",
    icon: FileText,
  },
  {
    id: "png_zip",
    label: "PNG Page Bundle (ZIP)",
    desc: "Lossless numbered PNG files for cover, pages, and credits.",
    icon: FileArchive,
  },
  {
    id: "jpg_zip",
    label: "JPG Page Bundle (ZIP)",
    desc: "Lightweight web-optimized numbered JPG bundle.",
    icon: FileArchive,
  },
  {
    id: "full_zip",
    label: "Complete Release Package (ZIP)",
    desc: "Contains PDF + all PNGs + all JPGs + JSON manifest.",
    icon: FileArchive,
  },
  {
    id: "single_png",
    label: "Single Page Render (PNG)",
    desc: "High-resolution export of a single comic page.",
    icon: ImageIcon,
  },
];

export function ComicExportPanel({
  projectId,
  issue,
  pages,
  exportJobs,
  onRefresh,
}: ComicExportPanelProps) {
  const [format, setFormat] = useState("pdf");
  const [resolutionPreset, setResolutionPreset] = useState("digital_standard");
  const [includeCover, setIncludeCover] = useState(true);
  const [includeCredits, setIncludeCredits] = useState(true);
  const [creditsText, setCreditsText] = useState(issue.creditsText || "");
  const [targetPageId, setTargetPageId] = useState(pages[0]?.id || "");
  const [running, setRunning] = useState(false);

  async function handleStartExport() {
    if (pages.length === 0) {
      toast.error("Add or plan pages before exporting.");
      return;
    }
    setRunning(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          resolutionPreset,
          includeCover,
          includeCredits,
          creditsText,
          pageId: format === "single_png" ? targetPageId || pages[0]?.id : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Export failed");
      toast.success(`Export completed (${json.job.format.toUpperCase()})`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-6 rounded-2xl border border-[--border-subtle] bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-[--text-primary]">
          Export Comic Book
        </h2>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[--text-muted]">
            Output Format
          </label>
          <div className="grid gap-2">
            {FORMAT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = format === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                    selected
                      ? "border-primary bg-primary/5"
                      : "border-[--border-subtle] hover:bg-[--surface]"
                  }`}
                >
                  <Icon className={`mt-0.5 h-4 w-4 ${selected ? "text-primary" : "text-[--text-muted]"}`} />
                  <div>
                    <p className="text-xs font-bold text-[--text-primary]">{opt.label}</p>
                    <p className="text-[11px] text-[--text-muted]">{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Resolution Preset</label>
            <select
              value={resolutionPreset}
              onChange={(e) => setResolutionPreset(e.target.value)}
              className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2.5 text-xs"
            >
              <option value="digital_standard">Digital Standard (1x)</option>
              <option value="high_res">High Resolution (1.5x)</option>
              <option value="print_300dpi">Print RGB High-Res (2x)</option>
            </select>
          </div>

          {format === "single_png" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Select Page</label>
              <select
                value={targetPageId || pages[0]?.id || ""}
                onChange={(e) => setTargetPageId(e.target.value)}
                className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2.5 text-xs"
              >
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    Page {p.pageNumber}: {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {format !== "single_png" && (
          <div className="space-y-3 rounded-xl bg-[--surface] p-3 text-xs">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={includeCover}
                onChange={(e) => setIncludeCover(e.target.checked)}
              />
              Include Front Cover (if active/approved cover exists)
            </label>
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={includeCredits}
                onChange={(e) => setIncludeCredits(e.target.checked)}
              />
              Include Credits / Cast Page at end
            </label>
            {includeCredits && (
              <textarea
                rows={2}
                value={creditsText}
                onChange={(e) => setCreditsText(e.target.value)}
                placeholder="Credits text shown on final page..."
                className="w-full rounded-lg border border-[--border-subtle] bg-white px-2.5 py-1.5 text-xs"
              />
            )}
          </div>
        )}

        <Button className="w-full" onClick={handleStartExport} disabled={running}>
          {running ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          Generate & Package Export
        </Button>
      </div>

      {/* Export History */}
      <div className="lg:col-span-6 rounded-2xl border border-[--border-subtle] bg-white p-5 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-[--text-primary]">
          Export Artifacts ({exportJobs.length})
        </h2>

        {exportJobs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[--border-subtle] p-8 text-center text-xs text-[--text-muted]">
            No exports yet. Choose a format on the left to build a downloadable comic package.
          </p>
        ) : (
          <div className="space-y-2.5">
            {exportJobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[--border-subtle] p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {job.status === "completed" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : job.status === "failed" ? (
                      <XCircle className="h-4 w-4 text-red-500" />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    )}
                    <span className="font-bold uppercase">{job.format}</span>
                    <span className="rounded bg-[--surface] px-1.5 py-0.5 text-[10px]">
                      {job.resolutionPreset}
                    </span>
                  </div>
                  <p className="text-[11px] text-[--text-muted]">
                    Pages: {job.completedPages}/{job.totalPages}
                    {job.fileSizeBytes
                      ? ` · ${(job.fileSizeBytes / 1024).toFixed(1)} KB`
                      : ""}
                    {job.error ? ` · Error: ${job.error}` : ""}
                  </p>
                </div>

                {job.status === "completed" && job.fileUrl && (
                  <a
                    href={`/api/projects/${projectId}/comics/${issue.id}/export/${job.id}/download`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

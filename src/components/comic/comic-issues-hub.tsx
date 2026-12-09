"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { DIMENSION_PRESETS, type DimensionPreset } from "@/lib/comic/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import type { WorkflowStatusSummary } from "@/lib/theory/types";
import {
  BookOpenCheck,
  CheckCircle2,
  Copy,
  Download,
  Layers,
  Loader2,
  Plus,
  Trash2,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";

interface IssueRow {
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
}

interface ComicIssuesHubProps {
  projectId: string;
  projectTitle: string;
  approvedStories: Array<{
    id: string;
    title: string;
    versionNum: number;
    logline: string;
  }>;
  characters: Array<{
    id: string;
    name: string;
    approvalStatus: string;
  }>;
  issues: IssueRow[];
  workflow: WorkflowStatusSummary | null;
  onRefresh: () => void;
}

const VISUAL_STYLE_OPTIONS = [
  { value: "modern_comic", label: "Modern Western Comic" },
  { value: "cinematic_noir", label: "Cinematic Noir" },
  { value: "anime_manga", label: "Manga / Anime Clean Ink" },
  { value: "vibrant_superhero", label: "Vibrant Superhero Gloss" },
  { value: "indie_watercolor", label: "Indie Painted Watercolor" },
];

export function ComicIssuesHub({
  projectId,
  projectTitle,
  approvedStories,
  characters,
  issues,
  workflow,
  onRefresh,
}: ComicIssuesHubProps) {
  const router = useRouter();
  const locale = useLocale();
  const [showCreate, setShowCreate] = useState(issues.length === 0);
  const [creating, setCreating] = useState(false);
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null);

  const [title, setTitle] = useState(`${projectTitle} — Issue #1`);
  const [seriesTitle, setSeriesTitle] = useState(projectTitle);
  const [issueNumber, setIssueNumber] = useState(issues.length + 1);
  const [targetPageCount, setTargetPageCount] = useState(4);
  const [readingDirection, setReadingDirection] = useState<"ltr" | "rtl">("ltr");
  const [dimensionPreset, setDimensionPreset] =
    useState<Exclude<DimensionPreset, "custom">>("digital_portrait");
  const [visualStyle, setVisualStyle] = useState("modern_comic");
  const [storyVersionId, setStoryVersionId] = useState(approvedStories[0]?.id || "");
  const [creditsText, setCreditsText] = useState(
    `Created with ZAM AI Comic Builder Pro · Project: ${projectTitle}`
  );

  const approvedCharCount = characters.filter((c) => c.approvalStatus === "approved").length;

  async function handleCreateIssue() {
    if (!title.trim()) {
      toast.error("Please enter an issue title.");
      return;
    }
    setCreating(true);
    try {
      const preset = DIMENSION_PRESETS[dimensionPreset];
      const res = await apiFetch(`/api/projects/${projectId}/comics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          seriesTitle: seriesTitle.trim() || projectTitle,
          issueNumber,
          storyVersionId: storyVersionId || undefined,
          targetPageCount,
          readingDirection,
          dimensionPreset,
          pageWidth: preset.width,
          pageHeight: preset.height,
          visualStyle,
          creditsText,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create comic issue");
      toast.success(`Created "${json.issue.title}"`);
      router.push(`/${locale}/project/${projectId}/comics/${json.issue.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }

  async function handleDuplicate(issueId: string) {
    setBusyIssueId(issueId);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issueId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Duplicate failed");
      toast.success(`Duplicated as "${json.issue.title}"`);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Duplicate failed");
    } finally {
      setBusyIssueId(null);
    }
  }

  async function handleDelete(issueId: string, issueTitle: string) {
    if (!window.confirm(`Delete comic issue "${issueTitle}" and all its pages/panels?`)) {
      return;
    }
    setBusyIssueId(issueId);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issueId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Delete failed");
      }
      toast.success("Comic issue deleted");
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyIssueId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            <Layers className="h-4 w-4" />
            Comic Studio · Issue Planner &amp; Page Editor
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-[--text-primary]">
            Comic Issues — {projectTitle}
          </h1>
          <p className="mt-1 text-sm text-[--text-secondary]">
            Plan comic pages, break scenes into panels with approved character references, letter dialogues, design covers, and export print/digital PDF or image bundles.
          </p>
        </div>

        {!showCreate && (
          <Button onClick={() => setShowCreate(true)} className="rounded-xl">
            <Plus className="mr-1.5 h-4 w-4" />
            New Comic Issue
          </Button>
        )}
      </div>

      {/* Foundation Status Bar */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[--border-subtle] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[--text-muted]">
            Approved Story
          </p>
          <p className="mt-1 text-sm font-bold text-[--text-primary]">
            {approvedStories.length > 0
              ? `v${approvedStories[0].versionNum}: ${approvedStories[0].title}`
              : "Not approved yet"}
          </p>
          {approvedStories.length === 0 && (
            <Link
              href={`/${locale}/project/${projectId}/theory/story`}
              className="mt-1 inline-block text-xs font-medium text-primary hover:underline"
            >
              Approve Story Foundation →
            </Link>
          )}
        </div>

        <div className="rounded-xl border border-[--border-subtle] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[--text-muted]">
            Character Canon
          </p>
          <p className="mt-1 text-sm font-bold text-[--text-primary]">
            {approvedCharCount} / {characters.length} approved
          </p>
          <Link
            href={`/${locale}/project/${projectId}/theory/characters`}
            className="mt-1 inline-block text-xs font-medium text-primary hover:underline"
          >
            Review Character Studio →
          </Link>
        </div>

        <div className="rounded-xl border border-[--border-subtle] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[--text-muted]">
            Workflow Gate
          </p>
          <div className="mt-1 flex items-center gap-1.5 text-sm font-bold">
            {workflow?.readyForComicPlanning ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-emerald-700">Ready for Comic Planning</span>
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span className="text-amber-800">Drafting Enabled (Approve Story & Chars recommended)</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Create Issue Panel */}
      {showCreate && (
        <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[--border-subtle] pb-3">
            <h2 className="text-base font-bold text-[--text-primary]">
              Create New Comic Issue
            </h2>
            {issues.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setShowCreate(false)}>
                Close
              </Button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Issue Title
              </label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Series Title
              </label>
              <Input value={seriesTitle} onChange={(e) => setSeriesTitle(e.target.value)} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Issue #
              </label>
              <Input
                type="number"
                min={1}
                value={issueNumber}
                onChange={(e) => setIssueNumber(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Target Page Count
              </label>
              <Input
                type="number"
                min={1}
                max={40}
                value={targetPageCount}
                onChange={(e) =>
                  setTargetPageCount(Math.max(1, Math.min(40, Number(e.target.value) || 4)))
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Page Size Preset
              </label>
              <select
                value={dimensionPreset}
                onChange={(e) =>
                  setDimensionPreset(e.target.value as Exclude<DimensionPreset, "custom">)
                }
                className="select-apple"
              >
                {Object.entries(DIMENSION_PRESETS).map(([k, val]) => (
                  <option key={k} value={k}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Reading Direction
              </label>
              <select
                value={readingDirection}
                onChange={(e) => setReadingDirection(e.target.value as "ltr" | "rtl")}
                className="select-apple"
              >
                <option value="ltr">Left-to-Right (Western Comic)</option>
                <option value="rtl">Right-to-Left (Manga / Tankobon)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Visual Style
              </label>
              <select
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                className="select-apple"
              >
                {VISUAL_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Linked Story Foundation
              </label>
              <select
                value={storyVersionId}
                onChange={(e) => setStoryVersionId(e.target.value)}
                className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2.5 text-sm"
              >
                <option value="">Latest / Default</option>
                {approvedStories.map((st) => (
                  <option key={st.id} value={st.id}>
                    v{st.versionNum}: {st.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
                Default Credits Line
              </label>
              <Input
                value={creditsText}
                onChange={(e) => setCreditsText(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={handleCreateIssue} disabled={creating}>
              {creating ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <BookOpenCheck className="mr-1.5 h-4 w-4" />
              )}
              Create Comic Issue & Open Studio
            </Button>
          </div>
        </div>
      )}

      {/* Existing Issues List */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[--text-muted]">
          Issues ({issues.length})
        </h2>
        {issues.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[--border-subtle] bg-white/60 p-8 text-center text-sm text-[--text-muted]">
            No comic issues yet. Create your first issue above to begin planning pages and panels.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {issues.map((issue) => (
              <div
                key={issue.id}
                className="flex flex-col justify-between rounded-2xl border border-[--border-subtle] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-full bg-[--surface] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[--text-muted]">
                        Issue #{issue.issueNumber} · {issue.readingDirection.toUpperCase()}
                      </span>
                      <h3 className="mt-1.5 text-lg font-bold text-[--text-primary]">
                        {issue.title}
                      </h3>
                      <p className="text-xs text-[--text-muted]">
                        {issue.seriesTitle} · {issue.pageWidth}×{issue.pageHeight}px ·{" "}
                        {issue.visualStyle.replace(/_/g, " ")}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        issue.planApprovedAt
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {issue.planApprovedAt ? "Plan Approved" : issue.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1 text-xs text-[--text-muted]">
                    <span>
                      Pages: <strong>{issue.pageCount}</strong> / {issue.targetPageCount}
                    </span>
                    <span>
                      Panels Rendered: <strong>{issue.completedPanelCount}</strong> /{" "}
                      {issue.panelCount}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[--border-subtle] pt-3">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyIssueId === issue.id}
                      onClick={() => handleDuplicate(issue.id)}
                      title="Duplicate issue"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyIssueId === issue.id}
                      onClick={() => handleDelete(issue.id, issue.title)}
                      title="Delete issue"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                    {issue.latestExport?.fileUrl && issue.latestExport.status === "completed" && (
                      <a
                        href={`/api/projects/${projectId}/comics/${issue.id}/export/${issue.latestExport.id}/download`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[--border-subtle] px-2.5 py-1 text-[11px] font-semibold text-[--text-primary] hover:bg-[--surface]"
                      >
                        <Download className="h-3 w-3" />
                        {issue.latestExport.format.toUpperCase()}
                      </a>
                    )}
                  </div>

                  <Link
                    href={`/${locale}/project/${projectId}/comics/${issue.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
                  >
                    Open Studio
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import type { ComicPageDTO } from "@/lib/comic/types";
import type { ComicIssueDTO } from "./studio-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Columns3,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";

interface ComicPlannerViewProps {
  projectId: string;
  issue: ComicIssueDTO;
  pages: ComicPageDTO[];
  onRefresh: () => Promise<void> | void;
  onOpenPageInEditor: (pageId: string) => void;
}

export function ComicPlannerView({
  projectId,
  issue,
  pages,
  onRefresh,
  onOpenPageInEditor,
}: ComicPlannerViewProps) {
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const textGuard = useModelGuard("text");

  const [planning, setPlanning] = useState(false);
  const [approvingPlan, setApprovingPlan] = useState(false);
  const [targetPageCount, setTargetPageCount] = useState(issue.targetPageCount || 4);
  const [planNotes, setPlanNotes] = useState("");
  const [breakingPageId, setBreakingPageId] = useState<string | null>(null);
  const [savingPageId, setSavingPageId] = useState<string | null>(null);
  const [pageDrafts, setPageDrafts] = useState<
    Record<
      string,
      {
        title: string;
        purpose: string;
        beatSummary: string;
        pacing: ComicPageDTO["pacing"];
        pageType: ComicPageDTO["pageType"];
      }
    >
  >({});

  function getDraft(page: ComicPageDTO) {
    return (
      pageDrafts[page.id] ?? {
        title: page.title,
        purpose: page.purpose,
        beatSummary: page.beatSummary,
        pacing: page.pacing,
        pageType: page.pageType,
      }
    );
  }

  function updateDraft(
    page: ComicPageDTO,
    patch: Partial<{
      title: string;
      purpose: string;
      beatSummary: string;
      pacing: ComicPageDTO["pacing"];
      pageType: ComicPageDTO["pageType"];
    }>
  ) {
    const current = getDraft(page);
    setPageDrafts((prev) => ({
      ...prev,
      [page.id]: { ...current, ...patch },
    }));
  }

  async function handleGeneratePlan() {
    if (!textGuard()) return;
    setPlanning(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/plan`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelConfig: getModelConfig(),
            targetPageCount,
            planNotes: planNotes.trim() || undefined,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Page planning failed");
      toast.success(`Generated ${json.pages?.length ?? targetPageCount}-page comic plan`);
      setPageDrafts({});
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Page planning failed");
    } finally {
      setPlanning(false);
    }
  }

  async function handleApprovePlan() {
    setApprovingPlan(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve_plan" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not approve plan");
      toast.success("Page plan approved! Ready for panel breakdown.");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setApprovingPlan(false);
    }
  }

  async function handleSavePage(page: ComicPageDTO) {
    const draft = getDraft(page);
    setSavingPageId(page.id);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/pages`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageId: page.id,
            ...draft,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save page");
      toast.success(`Saved Page ${page.pageNumber}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingPageId(null);
    }
  }

  async function handleBreakdownPage(pageId: string, pageNumber: number) {
    if (!textGuard()) return;
    setBreakingPageId(pageId);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/pages/${pageId}/breakdown`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modelConfig: getModelConfig() }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Panel breakdown failed");
      toast.success(
        `Page ${pageNumber}: planned ${json.panels?.length ?? 0} panel(s) & ${json.textObjects?.length ?? 0} bubble(s)`
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Breakdown failed");
    } finally {
      setBreakingPageId(null);
    }
  }

  async function handleAddBlankPage() {
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/pages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "add", layoutId: "grid_4" }),
        }
      );
      if (!res.ok) throw new Error("Failed to add page");
      toast.success("Added blank comic page");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Add page failed");
    }
  }

  async function handleMovePage(pageIndex: number, delta: -1 | 1) {
    const swapIdx = pageIndex + delta;
    if (swapIdx < 0 || swapIdx >= pages.length) return;
    const ids = pages.map((p) => p.id);
    const tmp = ids[pageIndex];
    ids[pageIndex] = ids[swapIdx];
    ids[swapIdx] = tmp;

    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/pages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reorder", orderedPageIds: ids }),
        }
      );
      if (!res.ok) throw new Error("Reorder failed");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reorder failed");
    }
  }

  async function handleDeletePage(pageId: string, pageNum: number) {
    if (!window.confirm(`Delete Page ${pageNum}?`)) return;
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/pages?pageId=${pageId}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      toast.success(`Deleted Page ${pageNum}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div className="space-y-6">
      {/* AI Page Planner Card */}
      <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[--text-primary]">
              Step 1 · Comic Issue Page Plan
            </h2>
            <p className="text-xs text-[--text-muted]">
              Generate a sequential page-by-page breakdown from your approved story, customize beats & pacing, approve the plan, then break each page into panels.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {issue.planApprovedAt ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Plan Approved
              </span>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={pages.length === 0 || approvingPlan}
                onClick={handleApprovePlan}
              >
                {approvingPlan ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                )}
                Approve Page Plan
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-4 items-end">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
              Target Page Count
            </label>
            <Input
              type="number"
              min={1}
              max={30}
              value={targetPageCount}
              onChange={(e) =>
                setTargetPageCount(Math.max(1, Math.min(30, Number(e.target.value) || 4)))
              }
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[--text-primary]">
              Director Pacing Notes (optional)
            </label>
            <Input
              placeholder="e.g., Open with cold splash reveal, climax cliffhanger on final page"
              value={planNotes}
              onChange={(e) => setPlanNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={handleGeneratePlan} disabled={planning}>
              {planning ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-1.5 h-4 w-4" />
              )}
              {pages.length > 0 ? "Re-Plan Pages" : "Generate Page Plan"}
            </Button>
            <Button variant="outline" onClick={handleAddBlankPage} title="Add manual page">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Planned Pages List */}
      <div className="space-y-3">
        {pages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[--border-subtle] bg-white/60 p-10 text-center text-sm text-[--text-muted]">
            No pages planned yet. Click <strong>Generate Page Plan</strong> or{" "}
            <strong>+</strong> to add your first comic page.
          </div>
        ) : (
          pages.map((pg, idx) => {
            const draft = getDraft(pg);
            const hasPanels = pg.panels.length > 0;
            return (
              <div
                key={pg.id}
                className="rounded-2xl border border-[--border-subtle] bg-white p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[--border-subtle] pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                      P{pg.pageNumber}
                    </span>
                    <span className="text-xs font-semibold text-[--text-muted]">
                      Layout: {pg.layoutId} · {pg.panels.length} panel(s) ·{" "}
                      {pg.textObjects.length} text element(s)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      onClick={() => handleMovePage(idx, -1)}
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === pages.length - 1}
                      onClick={() => handleMovePage(idx, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={savingPageId === pg.id}
                      onClick={() => handleSavePage(pg)}
                    >
                      {savingPageId === pg.id ? (
                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="mr-1 h-3.5 w-3.5" />
                      )}
                      Save Beat
                    </Button>
                    <Button
                      size="sm"
                      disabled={breakingPageId === pg.id}
                      onClick={() => handleBreakdownPage(pg.id, pg.pageNumber)}
                    >
                      {breakingPageId === pg.id ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {hasPanels ? "Re-Breakdown Panels" : "Breakdown Panels"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenPageInEditor(pg.id)}
                    >
                      <Columns3 className="mr-1 h-3.5 w-3.5" />
                      Open in Editor
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeletePage(pg.id, pg.pageNumber)}
                      title="Delete page"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-4">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[--text-muted]">
                      Page Title
                    </label>
                    <Input
                      value={draft.title}
                      onChange={(e) => updateDraft(pg, { title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[--text-muted]">
                      Pacing
                    </label>
                    <select
                      value={draft.pacing}
                      onChange={(e) =>
                        updateDraft(pg, {
                          pacing: e.target.value as ComicPageDTO["pacing"],
                        })
                      }
                      className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2 text-xs"
                    >
                      <option value="balanced">Balanced</option>
                      <option value="slow_emotional">Slow / Emotional</option>
                      <option value="fast_action">Fast Action</option>
                      <option value="splash">Full Splash</option>
                      <option value="spread">Double Spread</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[--text-muted]">
                      Page Type
                    </label>
                    <select
                      value={draft.pageType}
                      onChange={(e) =>
                        updateDraft(pg, {
                          pageType: e.target.value as ComicPageDTO["pageType"],
                        })
                      }
                      className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2 text-xs"
                    >
                      <option value="story">Story Page</option>
                      <option value="splash">Splash Reveal</option>
                      <option value="spread">Spread</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[--text-muted]">
                      Story Purpose
                    </label>
                    <Input
                      value={draft.purpose}
                      onChange={(e) => updateDraft(pg, { purpose: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[--text-muted]">
                      Beat Summary
                    </label>
                    <textarea
                      rows={2}
                      value={draft.beatSummary}
                      onChange={(e) => updateDraft(pg, { beatSummary: e.target.value })}
                      className="w-full rounded-lg border border-[--border-subtle] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

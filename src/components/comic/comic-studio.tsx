"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import type { ComicTextType } from "@/lib/comic/types";
import type { IssueDetailResponse } from "./studio-types";
import { ComicPlannerView } from "./comic-planner-view";
import { ComicEditorCanvas } from "./comic-editor-canvas";
import { ComicPropertiesPanel } from "./comic-properties-panel";
import { ComicCoverStudio } from "./comic-cover-studio";
import { ComicExportPanel } from "./comic-export-panel";
import { toast } from "sonner";
import {
  ArrowLeft,
  BookOpen,
  Download,
  Image as ImageIcon,
  Layers,
  LayoutPanelTop,
} from "lucide-react";

interface UndoAction {
  label: string;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

interface ComicStudioProps {
  projectId: string;
  data: IssueDetailResponse;
  onRefresh: () => Promise<void>;
}

type StudioTab = "planner" | "editor" | "cover" | "export";

export function ComicStudio({ projectId, data, onRefresh }: ComicStudioProps) {
  const locale = useLocale();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const imageGuard = useModelGuard("image");

  const { issue, pages, covers, characters, exportJobs } = data;
  const [tab, setTab] = useState<StudioTab>(
    pages.some((p) => p.panels.length > 0) ? "editor" : "planner"
  );
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id || "");
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(
    pages[0]?.panels[0]?.id ?? null
  );
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [inspectorMode, setInspectorMode] = useState<"page" | "panel" | "text">(
    "panel"
  );
  const [busyBatch, setBusyBatch] = useState(false);
  const [busyRender, setBusyRender] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoAction[]>([]);
  const [redoStack, setRedoStack] = useState<UndoAction[]>([]);

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0] ?? null;
  const selectedPanel =
    activePage?.panels.find((pn) => pn.id === selectedPanelId) ??
    activePage?.panels[0] ??
    null;
  const selectedText =
    activePage?.textObjects.find((t) => t.id === selectedTextId) ?? null;

  const pushHistory = useCallback((action: UndoAction) => {
    setUndoStack((prev) => [...prev.slice(-19), action]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(async () => {
    const top = undoStack[undoStack.length - 1];
    if (!top) return;
    setUndoStack((prev) => prev.slice(0, -1));
    await top.undo();
    setRedoStack((prev) => [...prev.slice(-19), top]);
    toast.info(`Undid: ${top.label}`);
    await onRefresh();
  }, [undoStack, onRefresh]);

  const handleRedo = useCallback(async () => {
    const top = redoStack[redoStack.length - 1];
    if (!top) return;
    setRedoStack((prev) => prev.slice(0, -1));
    await top.redo();
    setUndoStack((prev) => [...prev.slice(-19), top]);
    toast.info(`Redid: ${top.label}`);
    await onRefresh();
  }, [redoStack, onRefresh]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) void handleRedo();
        else void handleUndo();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  async function handleAddPage() {
    const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", layoutId: "grid_4" }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Failed to add page");
      return;
    }
    setActivePageId(json.page.id);
    toast.success(`Added Page ${json.page.pageNumber}`);
    await onRefresh();
  }

  async function handleDuplicatePage(pageId: string) {
    const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate", pageId }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Duplicate page failed");
      return;
    }
    setActivePageId(json.page.id);
    toast.success("Duplicated page");
    await onRefresh();
  }

  async function handleReorderPage(index: number, delta: -1 | 1) {
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= pages.length) return;
    const ids = pages.map((p) => p.id);
    const tmp = ids[index];
    ids[index] = ids[swapIdx];
    ids[swapIdx] = tmp;
    await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reorder", orderedPageIds: ids }),
    });
    await onRefresh();
  }

  async function handleDeletePage(pageId: string, pageNum: number) {
    if (!window.confirm(`Delete Page ${pageNum}?`)) return;
    const res = await apiFetch(
      `/api/projects/${projectId}/comics/${issue.id}/pages?pageId=${pageId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success(`Deleted Page ${pageNum}`);
      if (activePageId === pageId) setActivePageId("");
      await onRefresh();
    }
  }

  async function handleToggleDirection() {
    const nextDir = issue.readingDirection === "ltr" ? "rtl" : "ltr";
    const res = await apiFetch(`/api/projects/${projectId}/comics/${issue.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ readingDirection: nextDir }),
    });
    if (res.ok) {
      toast.success(`Switched reading direction to ${nextDir.toUpperCase()}`);
      await onRefresh();
    }
  }

  async function handleAddTextObject(type: ComicTextType) {
    if (!activePage) return;
    const res = await apiFetch(
      `/api/projects/${projectId}/comics/${issue.id}/text-objects`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: activePage.id,
          panelId: selectedPanel?.id ?? null,
          type,
        }),
      }
    );
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Failed to add text object");
      return;
    }
    setSelectedTextId(json.textObject.id);
    setInspectorMode("text");
    await onRefresh();
  }

  async function handleMoveTextObject(
    textId: string,
    prevX: number,
    prevY: number,
    nextX: number,
    nextY: number
  ) {
    const patchPos = async (x: number, y: number) => {
      await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/text-objects`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ textObjectId: textId, x, y }),
        }
      );
    };
    await patchPos(nextX, nextY);
    pushHistory({
      label: "Move text element",
      undo: () => patchPos(prevX, prevY),
      redo: () => patchPos(nextX, nextY),
    });
    await onRefresh();
  }

  async function handleApplyLayoutWithUndo(
    prevLayoutId: string,
    nextLayoutId: string
  ) {
    if (!activePage || prevLayoutId === nextLayoutId) return;
    const patchLayout = async (layoutId: string) => {
      await apiFetch(`/api/projects/${projectId}/comics/${issue.id}/pages`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId: activePage.id, layoutId }),
      });
    };
    await patchLayout(nextLayoutId);
    pushHistory({
      label: "Switch page layout",
      undo: () => patchLayout(prevLayoutId),
      redo: () => patchLayout(nextLayoutId),
    });
    toast.success(`Applied layout "${nextLayoutId}"`);
    await onRefresh();
  }

  async function handleBatchGeneratePage() {
    if (!activePage) return;
    if (!imageGuard()) return;
    setBusyBatch(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/generate-batch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelConfig: getModelConfig(),
            pageId: activePage.id,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Batch generation failed");
      toast.success(
        `Generated ${json.generated}/${json.total} panel(s) on Page ${activePage.pageNumber}`
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Batch generation failed");
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleRenderProofPng() {
    if (!activePage) return;
    setBusyRender(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issue.id}/pages/${activePage.id}/render`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolutionScale: 1 }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Page render failed");
      toast.success(
        `Rendered Page ${activePage.pageNumber} (${json.width}×${json.height} via ${json.engine})`
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Render failed");
    } finally {
      setBusyRender(false);
    }
  }

  const tabs: Array<{ id: StudioTab; label: string; icon: typeof Layers }> = [
    { id: "planner", label: "1. Page Plan & Breakdown", icon: BookOpen },
    { id: "editor", label: "2. Comic Page Editor", icon: LayoutPanelTop },
    { id: "cover", label: "3. Cover Studio", icon: ImageIcon },
    { id: "export", label: "4. Export Center", icon: Download },
  ];

  return (
    <div className="space-y-4">
      {/* Issue Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[--border-subtle] bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/${locale}/project/${projectId}/comics`}
            className="inline-flex items-center gap-1 rounded-lg border border-[--border-subtle] px-2.5 py-1.5 text-xs font-medium hover:bg-[--surface]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Issues
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-[--text-primary]">
              {issue.title}
            </h1>
            <p className="text-[11px] text-[--text-muted]">
              Issue #{issue.issueNumber} · {issue.pageWidth}×{issue.pageHeight}px ·{" "}
              {issue.readingDirection.toUpperCase()} · {pages.length} page(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[--surface] p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-white text-primary shadow-sm"
                    : "text-[--text-muted] hover:text-[--text-primary]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      {tab === "planner" && (
        <ComicPlannerView
          projectId={projectId}
          issue={issue}
          pages={pages}
          onRefresh={onRefresh}
          onOpenPageInEditor={(pgId) => {
            setActivePageId(pgId);
            setTab("editor");
          }}
        />
      )}

      {tab === "editor" && (
        <div className="flex flex-col xl:flex-row gap-4 items-start">
          <ComicEditorCanvas
            pages={pages}
            activePage={activePage}
            pageWidth={issue.pageWidth}
            pageHeight={issue.pageHeight}
            readingDirection={issue.readingDirection}
            selectedPanelId={selectedPanel?.id ?? null}
            selectedTextId={selectedText?.id ?? null}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            busyBatch={busyBatch}
            busyRender={busyRender}
            onSelectPage={(pgId) => {
              setActivePageId(pgId);
              const pg = pages.find((p) => p.id === pgId);
              setSelectedPanelId(pg?.panels[0]?.id ?? null);
              setSelectedTextId(null);
            }}
            onSelectPanel={(panelId) => {
              setSelectedPanelId(panelId);
              setInspectorMode("panel");
            }}
            onSelectText={(textId) => {
              setSelectedTextId(textId);
              setInspectorMode("text");
            }}
            onAddPage={handleAddPage}
            onDuplicatePage={handleDuplicatePage}
            onReorderPage={handleReorderPage}
            onDeletePage={handleDeletePage}
            onToggleDirection={handleToggleDirection}
            onAddTextObject={handleAddTextObject}
            onMoveTextObject={handleMoveTextObject}
            onBatchGeneratePage={handleBatchGeneratePage}
            onRenderProofPng={handleRenderProofPng}
            onUndo={() => void handleUndo()}
            onRedo={() => void handleRedo()}
          />

          <ComicPropertiesPanel
            projectId={projectId}
            issueId={issue.id}
            activePage={activePage}
            selectedPanel={selectedPanel}
            selectedText={selectedText}
            characters={characters}
            inspectorMode={inspectorMode}
            onChangeMode={setInspectorMode}
            onRefresh={onRefresh}
            onApplyLayoutWithUndo={handleApplyLayoutWithUndo}
          />
        </div>
      )}

      {tab === "cover" && (
        <ComicCoverStudio
          projectId={projectId}
          issue={issue}
          covers={covers}
          characters={characters}
          onRefresh={onRefresh}
        />
      )}

      {tab === "export" && (
        <ComicExportPanel
          projectId={projectId}
          issue={issue}
          pages={pages}
          exportJobs={exportJobs}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}

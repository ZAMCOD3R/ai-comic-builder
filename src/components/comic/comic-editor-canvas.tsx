"use client";

import { useMemo, useRef, useState } from "react";
import { uploadUrl } from "@/lib/utils/upload-url";
import { detectTextCollisions } from "@/lib/comic/layouts";
import { buildComicPageSvg } from "@/lib/comic/svg-renderer";
import type {
  ComicPageDTO,
  ComicTextType,
  ReadingDirection,
} from "@/lib/comic/types";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  FileImage,
  MessageSquare,
  Plus,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface ComicEditorCanvasProps {
  pages: ComicPageDTO[];
  activePage: ComicPageDTO | null;
  pageWidth: number;
  pageHeight: number;
  readingDirection: ReadingDirection;
  selectedPanelId: string | null;
  selectedTextId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  busyBatch: boolean;
  busyRender: boolean;
  onSelectPage: (pageId: string) => void;
  onSelectPanel: (panelId: string) => void;
  onSelectText: (textId: string) => void;
  onAddPage: () => void;
  onDuplicatePage: (pageId: string) => void;
  onReorderPage: (index: number, delta: -1 | 1) => void;
  onDeletePage: (pageId: string, pageNum: number) => void;
  onToggleDirection: () => void;
  onAddTextObject: (type: ComicTextType) => void;
  onMoveTextObject: (
    textId: string,
    prevX: number,
    prevY: number,
    nextX: number,
    nextY: number
  ) => Promise<void> | void;
  onBatchGeneratePage: () => void;
  onRenderProofPng: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

export function ComicEditorCanvas({
  pages,
  activePage,
  pageWidth,
  pageHeight,
  readingDirection,
  selectedPanelId,
  selectedTextId,
  canUndo,
  canRedo,
  busyBatch,
  busyRender,
  onSelectPage,
  onSelectPanel,
  onSelectText,
  onAddPage,
  onDuplicatePage,
  onReorderPage,
  onDeletePage,
  onToggleDirection,
  onAddTextObject,
  onMoveTextObject,
  onBatchGeneratePage,
  onRenderProofPng,
  onUndo,
  onRedo,
}: ComicEditorCanvasProps) {
  const [zoom, setZoom] = useState(0.55);
  const [dragState, setDragState] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const displayPage = useMemo(() => {
    if (!activePage) return null;
    if (!dragState) return activePage;
    return {
      ...activePage,
      textObjects: activePage.textObjects.map((t) =>
        t.id === dragState.id ? { ...t, x: dragState.currX, y: dragState.currY } : t
      ),
    };
  }, [activePage, dragState]);

  const { svg, rects } = useMemo(() => {
    if (!displayPage) return { svg: "", rects: [] };
    return buildComicPageSvg({
      page: displayPage,
      pageWidth,
      pageHeight,
      readingDirection,
      resolveImageHref: (fileUrl) => uploadUrl(fileUrl),
    });
  }, [displayPage, pageWidth, pageHeight, readingDirection]);

  const collisions = useMemo(() => {
    if (!displayPage) return [];
    return detectTextCollisions(displayPage.textObjects, pageWidth, pageHeight);
  }, [displayPage, pageWidth, pageHeight]);

  const canvasPixelW = Math.round(pageWidth * zoom);
  const canvasPixelH = Math.round(pageHeight * zoom);

  function handleBubblePointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    textId: string,
    origX: number,
    origY: number
  ) {
    e.stopPropagation();
    onSelectText(textId);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      id: textId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX,
      origY,
      currX: origX,
      currY: origY,
    });
  }

  function handleBubblePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragState || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = (e.clientX - dragState.startClientX) / rect.width;
    const dy = (e.clientY - dragState.startClientY) / rect.height;
    const nextX = Math.max(0.01, Math.min(0.92, dragState.origX + dx));
    const nextY = Math.max(0.01, Math.min(0.94, dragState.origY + dy));
    setDragState((prev) => (prev ? { ...prev, currX: nextX, currY: nextY } : null));
  }

  function handleBubblePointerUp() {
    if (!dragState) return;
    const moved =
      Math.abs(dragState.currX - dragState.origX) > 0.004 ||
      Math.abs(dragState.currY - dragState.origY) > 0.004;
    const snapshot = dragState;
    setDragState(null);
    if (moved) {
      void onMoveTextObject(
        snapshot.id,
        snapshot.origX,
        snapshot.origY,
        snapshot.currX,
        snapshot.currY
      );
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3 min-w-0">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[--border-subtle] bg-white px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))}
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <span className="min-w-[44px] text-center text-xs font-semibold">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>

          <span className="mx-1 h-4 w-px bg-[--border-subtle]" />

          <Button
            size="sm"
            variant="ghost"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>

          <span className="mx-1 h-4 w-px bg-[--border-subtle]" />

          <Button
            size="sm"
            variant="outline"
            onClick={onToggleDirection}
            title="Toggle LTR / RTL comic reading flow"
          >
            {readingDirection === "rtl" ? "RTL Manga" : "LTR Comic"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={!activePage}
            onClick={() => onAddTextObject("speech_bubble")}
          >
            <MessageSquare className="mr-1 h-3.5 w-3.5" />
            + Speech
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activePage}
            onClick={() => onAddTextObject("thought_bubble")}
          >
            + Thought
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activePage}
            onClick={() => onAddTextObject("narration_box")}
          >
            + Narration
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activePage}
            onClick={() => onAddTextObject("sfx")}
          >
            + SFX
          </Button>

          <Button
            size="sm"
            disabled={!activePage || busyBatch}
            onClick={onBatchGeneratePage}
          >
            <Sparkles className="mr-1 h-3.5 w-3.5" />
            {busyBatch ? "Generating..." : "Generate Page Art"}
          </Button>

          <Button
            size="sm"
            variant="secondary"
            disabled={!activePage || busyRender}
            onClick={onRenderProofPng}
            title="Render composite PNG on server"
          >
            <FileImage className="mr-1 h-3.5 w-3.5" />
            {busyRender ? "Rendering..." : "Render PNG"}
          </Button>
        </div>
      </div>

      {/* Collision Warning Banner */}
      {collisions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-700" />
          <span className="font-semibold">Lettering warnings:</span>
          {collisions.slice(0, 3).map((c, idx) => (
            <span key={`${c.textObjectId}-${idx}`} className="rounded bg-amber-100 px-2 py-0.5">
              {c.message}
            </span>
          ))}
        </div>
      )}

      {/* Workspace Row: Page Rail + Live Canvas */}
      <div className="flex gap-3 min-h-[560px]">
        {/* Left Page Thumbnails Rail */}
        <div className="w-44 flex-shrink-0 rounded-2xl border border-[--border-subtle] bg-white p-2.5 shadow-sm flex flex-col gap-2 max-h-[75vh] overflow-y-auto">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[--text-muted]">
              Pages ({pages.length})
            </span>
            <Button size="sm" variant="ghost" onClick={onAddPage} title="Add page">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>

          {pages.map((pg, idx) => {
            const isActive = activePage?.id === pg.id;
            const renderedPanels = pg.panels.filter((pn) => Boolean(pn.activeAssetId)).length;
            return (
              <div
                key={pg.id}
                onClick={() => onSelectPage(pg.id)}
                className={`cursor-pointer rounded-xl border p-2 text-xs transition ${
                  isActive
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-[--border-subtle] hover:bg-[--surface]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">Page {pg.pageNumber}</span>
                  {renderedPanels > 0 && renderedPanels === pg.panels.length && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[--text-muted]">
                  {pg.title}
                </p>
                <p className="text-[10px] text-[--text-muted]">
                  {renderedPanels}/{pg.panels.length} art · {pg.textObjects.length} text
                </p>

                {isActive && (
                  <div className="mt-1.5 flex items-center justify-end gap-0.5 border-t border-[--border-subtle] pt-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderPage(idx, -1);
                      }}
                      className="rounded p-1 hover:bg-white disabled:opacity-30"
                      title="Move page up"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderPage(idx, 1);
                      }}
                      className="rounded p-1 hover:bg-white disabled:opacity-30"
                      title="Move page down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicatePage(pg.id);
                      }}
                      className="rounded p-1 hover:bg-white"
                      title="Duplicate page"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePage(pg.id, pg.pageNumber);
                      }}
                      className="rounded p-1 text-red-500 hover:bg-white"
                      title="Delete page"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Interactive SVG Stage */}
        <div className="flex-1 overflow-auto rounded-2xl border border-[--border-subtle] bg-slate-200/80 p-6 flex items-start justify-center max-h-[75vh]">
          {!displayPage ? (
            <div className="my-auto text-center text-sm text-[--text-muted]">
              Select or add a comic page to edit.
            </div>
          ) : (
            <div
              ref={stageRef}
              className="relative flex-shrink-0 bg-white shadow-xl select-none"
              style={{ width: canvasPixelW, height: canvasPixelH }}
            >
              {/* Underlying Exact Vector/Raster SVG */}
              <div
                className="pointer-events-none h-full w-full [&_svg]:block [&_svg]:h-full [&_svg]:w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
              />

              {/* Panel Hitboxes */}
              {rects.map((rect, idx) => {
                const panel =
                  displayPage.panels.find((p) => p.panelOrder === rect.panelOrder) ??
                  displayPage.panels[idx];
                if (!panel) return null;
                const isSel = selectedPanelId === panel.id;
                return (
                  <button
                    key={panel.id}
                    type="button"
                    data-panel-id={panel.id}
                    onClick={() => onSelectPanel(panel.id)}
                    style={{
                      left: `${(rect.x / pageWidth) * 100}%`,
                      top: `${(rect.y / pageHeight) * 100}%`,
                      width: `${(rect.w / pageWidth) * 100}%`,
                      height: `${(rect.h / pageHeight) * 100}%`,
                    }}
                    className={`absolute transition-colors ${
                      isSel
                        ? "ring-3 ring-primary ring-offset-1 bg-primary/5"
                        : "hover:ring-2 hover:ring-primary/50"
                    }`}
                    title={`Select Panel #${panel.panelOrder}`}
                  />
                );
              })}

              {/* Draggable Text Object Hitboxes */}
              {displayPage.textObjects.map((obj) => {
                const isSel = selectedTextId === obj.id;
                return (
                  <div
                    key={obj.id}
                    data-text-id={obj.id}
                    onPointerDown={(e) =>
                      handleBubblePointerDown(e, obj.id, obj.x, obj.y)
                    }
                    onPointerMove={handleBubblePointerMove}
                    onPointerUp={handleBubblePointerUp}
                    style={{
                      left: `${obj.x * 100}%`,
                      top: `${obj.y * 100}%`,
                      width: `${obj.width * 100}%`,
                      height: `${obj.height * 100}%`,
                    }}
                    className={`absolute cursor-move rounded-lg ${
                      isSel
                        ? "ring-2 ring-blue-600 bg-blue-500/10"
                        : "hover:ring-2 hover:ring-blue-400/70"
                    }`}
                    title="Click to edit or drag to move"
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

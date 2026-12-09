"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import { COMIC_LAYOUT_TEMPLATES } from "@/lib/comic/layouts";
import type {
  ComicPageDTO,
  ComicPanelDTO,
  ComicTailDirection,
  ComicTextObjectDTO,
  ComicTextType,
} from "@/lib/comic/types";
import type { StudioCharacterRow } from "./studio-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  CheckCircle2,
  LayoutGrid,
  Loader2,
  MessageSquare,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";

interface ComicPropertiesPanelProps {
  projectId: string;
  issueId: string;
  activePage: ComicPageDTO | null;
  selectedPanel: ComicPanelDTO | null;
  selectedText: ComicTextObjectDTO | null;
  characters: StudioCharacterRow[];
  inspectorMode: "page" | "panel" | "text";
  onChangeMode: (mode: "page" | "panel" | "text") => void;
  onRefresh: () => Promise<void> | void;
  onApplyLayoutWithUndo: (prevLayoutId: string, nextLayoutId: string) => void;
}

const TAIL_OPTIONS: Array<{ value: ComicTailDirection; label: string }> = [
  { value: "bottom_left", label: "Bottom Left" },
  { value: "bottom_right", label: "Bottom Right" },
  { value: "top_left", label: "Top Left" },
  { value: "top_right", label: "Top Right" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "none", label: "No Tail" },
];

const TEXT_TYPE_OPTIONS: Array<{ value: ComicTextType; label: string }> = [
  { value: "speech_bubble", label: "Speech Bubble" },
  { value: "thought_bubble", label: "Thought Bubble" },
  { value: "whisper_bubble", label: "Whisper (Dashed)" },
  { value: "shout_bubble", label: "Shout Burst" },
  { value: "narration_box", label: "Narration Box" },
  { value: "caption_box", label: "Caption Box" },
  { value: "sfx", label: "Sound Effect (SFX)" },
];

export function ComicPropertiesPanel({
  projectId,
  issueId,
  activePage,
  selectedPanel,
  selectedText,
  characters,
  inspectorMode,
  onChangeMode,
  onRefresh,
  onApplyLayoutWithUndo,
}: ComicPropertiesPanelProps) {
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const imageGuard = useModelGuard("image");
  const panelUploadRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  // Page draft
  const [gutterPx, setGutterPx] = useState(activePage?.gutterPx ?? 16);
  const [borderPx, setBorderPx] = useState(activePage?.borderPx ?? 3);
  const [bgColor, setBgColor] = useState(activePage?.backgroundColor || "#ffffff");

  // Panel draft
  const [panelPrompt, setPanelPrompt] = useState(selectedPanel?.prompt || "");
  const [panelDesc, setPanelDesc] = useState(selectedPanel?.description || "");
  const [panelFraming, setPanelFraming] = useState(
    selectedPanel?.cameraFraming || "medium shot"
  );
  const [panelAngle, setPanelAngle] = useState(
    selectedPanel?.cameraAngle || "eye level"
  );
  const [panelCharIds, setPanelCharIds] = useState<string[]>(
    selectedPanel?.characterIds || []
  );
  const [cropX, setCropX] = useState(selectedPanel?.cropX ?? 0.5);
  const [cropY, setCropY] = useState(selectedPanel?.cropY ?? 0.5);
  const [cropScale, setCropScale] = useState(selectedPanel?.cropScale ?? 1);

  // Text draft
  const [textContent, setTextContent] = useState(selectedText?.content || "");
  const [textType, setTextType] = useState<ComicTextType>(
    selectedText?.type || "speech_bubble"
  );
  const [speakerName, setSpeakerName] = useState(selectedText?.speakerName || "");
  const [tailDir, setTailDir] = useState<ComicTailDirection>(
    selectedText?.tailDirection || "bottom_left"
  );
  const [fontFamily, setFontFamily] = useState(
    selectedText?.fontFamily || "comic_sans"
  );
  const [fontSize, setFontSize] = useState(selectedText?.fontSize ?? 15);
  const [textAlign, setTextAlign] = useState<"left" | "center" | "right">(
    selectedText?.textAlign || "center"
  );
  const [textBgColor, setTextBgColor] = useState(selectedText?.bgColor || "#ffffff");
  const [textBorderColor, setTextBorderColor] = useState(
    selectedText?.borderColor || "#111827"
  );
  const [textColor, setTextColor] = useState(selectedText?.textColor || "#111827");
  const [textW, setTextW] = useState(selectedText?.width ?? 0.24);
  const [textH, setTextH] = useState(selectedText?.height ?? 0.1);

  useEffect(() => {
    if (!activePage) return;
    setGutterPx(activePage.gutterPx ?? 16);
    setBorderPx(activePage.borderPx ?? 3);
    setBgColor(activePage.backgroundColor || "#ffffff");
  }, [activePage]);

  useEffect(() => {
    if (!selectedPanel) return;
    setPanelPrompt(selectedPanel.prompt || "");
    setPanelDesc(selectedPanel.description || "");
    setPanelFraming(selectedPanel.cameraFraming || "medium shot");
    setPanelAngle(selectedPanel.cameraAngle || "eye level");
    setPanelCharIds(selectedPanel.characterIds || []);
    setCropX(selectedPanel.cropX ?? 0.5);
    setCropY(selectedPanel.cropY ?? 0.5);
    setCropScale(selectedPanel.cropScale ?? 1);
  }, [selectedPanel]);

  useEffect(() => {
    if (!selectedText) return;
    setTextContent(selectedText.content || "");
    setTextType(selectedText.type || "speech_bubble");
    setSpeakerName(selectedText.speakerName || "");
    setTailDir(selectedText.tailDirection || "bottom_left");
    setFontFamily(selectedText.fontFamily || "comic_sans");
    setFontSize(selectedText.fontSize ?? 15);
    setTextAlign(selectedText.textAlign || "center");
    setTextBgColor(selectedText.bgColor || "#ffffff");
    setTextBorderColor(selectedText.borderColor || "#111827");
    setTextColor(selectedText.textColor || "#111827");
    setTextW(selectedText.width ?? 0.24);
    setTextH(selectedText.height ?? 0.1);
  }, [selectedText]);

  async function savePageStyle() {
    if (!activePage) return;
    setBusy(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/pages`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageId: activePage.id,
            gutterPx,
            borderPx,
            backgroundColor: bgColor,
          }),
        }
      );
      if (!res.ok) throw new Error("Failed to save page style");
      toast.success("Page layout style saved");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function savePanelMetadata(extra?: Record<string, unknown>) {
    if (!selectedPanel) return;
    setBusy(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/panels/${selectedPanel.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: panelDesc,
            cameraFraming: panelFraming,
            cameraAngle: panelAngle,
            prompt: panelPrompt,
            characterIds: panelCharIds,
            cropX,
            cropY,
            cropScale,
            ...extra,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update panel");
      toast.success("Panel updated");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function generatePanelArt() {
    if (!selectedPanel) return;
    if (!imageGuard()) return;
    setBusy(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/panels/${selectedPanel.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "generate",
            modelConfig: getModelConfig(),
            customPrompt: panelPrompt.trim() || undefined,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Panel art generation failed");
      toast.success(
        `Panel #${selectedPanel.panelOrder} artwork v${json.asset.assetVersion} ready (${json.quality.status})`
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPanelArt(file: File) {
    if (!selectedPanel) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/panels/${selectedPanel.id}`,
        { method: "POST", body: fd }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      toast.success(`Uploaded custom panel v${json.asset.assetVersion}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function runPanelQc() {
    if (!selectedPanel) return;
    setBusy(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/panels/${selectedPanel.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "qc" }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "QC failed");
      toast.info(`Panel QC: ${json.quality.status}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "QC failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveTextObject() {
    if (!selectedText) return;
    setBusy(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/text-objects`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            textObjectId: selectedText.id,
            type: textType,
            speakerName: speakerName || null,
            content: textContent,
            tailDirection: tailDir,
            fontFamily,
            fontSize,
            textAlign,
            bgColor: textBgColor,
            borderColor: textBorderColor,
            textColor,
            width: textW,
            height: textH,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save lettering");
      toast.success("Lettering updated");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTextObject() {
    if (!selectedText) return;
    setBusy(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/comics/${issueId}/text-objects?textObjectId=${selectedText.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Deleted text bubble");
      onChangeMode("page");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-80 xl:w-96 flex-shrink-0 rounded-2xl border border-[--border-subtle] bg-white shadow-sm flex flex-col max-h-[80vh]">
      {/* Mode Switcher */}
      <div className="grid grid-cols-3 border-b border-[--border-subtle] p-1 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => onChangeMode("page")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 ${
            inspectorMode === "page"
              ? "bg-primary/10 text-primary"
              : "text-[--text-muted] hover:text-[--text-primary]"
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          Layout
        </button>
        <button
          type="button"
          onClick={() => onChangeMode("panel")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 ${
            inspectorMode === "panel"
              ? "bg-primary/10 text-primary"
              : "text-[--text-muted] hover:text-[--text-primary]"
          }`}
        >
          <Square className="h-3.5 w-3.5" />
          Panel
        </button>
        <button
          type="button"
          onClick={() => onChangeMode("text")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 ${
            inspectorMode === "text"
              ? "bg-primary/10 text-primary"
              : "text-[--text-muted] hover:text-[--text-primary]"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Lettering
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {inspectorMode === "page" && activePage && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 font-bold text-[--text-primary]">
                Page {activePage.pageNumber} Layout Template
              </p>
              <p className="mb-2 text-[11px] text-[--text-muted]">
                Switching templates re-flows panels non-destructively (existing artwork stays safe).
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {COMIC_LAYOUT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      onApplyLayoutWithUndo(activePage.layoutId, tpl.id)
                    }
                    className={`rounded-xl border p-2 text-left transition ${
                      activePage.layoutId === tpl.id
                        ? "border-primary bg-primary/5 font-bold text-primary"
                        : "border-[--border-subtle] hover:bg-[--surface]"
                    }`}
                  >
                    <p className="text-[11px] truncate">{tpl.label}</p>
                    <p className="text-[10px] text-[--text-muted]">
                      {tpl.panelCount} slots
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[--border-subtle] pt-3">
              <div>
                <label className="mb-1 flex justify-between font-semibold">
                  <span>Gutter Spacing</span>
                  <span>{gutterPx}px</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={gutterPx}
                  onChange={(e) => setGutterPx(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <label className="mb-1 flex justify-between font-semibold">
                  <span>Panel Border Width</span>
                  <span>{borderPx}px</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={borderPx}
                  onChange={(e) => setBorderPx(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold">Page Background</label>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-8 w-full cursor-pointer rounded border border-[--border-subtle]"
                />
              </div>

              <Button
                size="sm"
                className="w-full"
                disabled={busy}
                onClick={savePageStyle}
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                Save Page Style
              </Button>
            </div>
          </div>
        )}

        {inspectorMode === "panel" && !selectedPanel && (
          <p className="text-[--text-muted]">
            Click any panel on the canvas to inspect, edit prompts, generate artwork, crop, or switch versions.
          </p>
        )}

        {inspectorMode === "panel" && selectedPanel && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Panel #{selectedPanel.panelOrder}
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  selectedPanel.qualityStatus === "passed"
                    ? "bg-emerald-100 text-emerald-700"
                    : selectedPanel.qualityStatus === "failed"
                      ? "bg-red-100 text-red-700"
                      : "bg-amber-100 text-amber-800"
                }`}
              >
                QC: {selectedPanel.qualityStatus}
              </span>
            </div>

            <div>
              <label className="mb-1 block font-semibold">Visual Prompt</label>
              <textarea
                rows={4}
                value={panelPrompt}
                onChange={(e) => setPanelPrompt(e.target.value)}
                className="w-full rounded-lg border border-[--border-subtle] p-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold">Framing</label>
                <Input
                  value={panelFraming}
                  onChange={(e) => setPanelFraming(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Angle</label>
                <Input
                  value={panelAngle}
                  onChange={(e) => setPanelAngle(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold">Characters in Panel</label>
              <div className="flex flex-wrap gap-1">
                {characters.map((ch) => {
                  const active = panelCharIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        setPanelCharIds((prev) =>
                          active
                            ? prev.filter((id) => id !== ch.id)
                            : [...prev, ch.id]
                        )
                      }
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${
                        active
                          ? "border-primary bg-primary/10 font-semibold text-primary"
                          : "border-[--border-subtle] text-[--text-muted]"
                      }`}
                    >
                      {ch.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl bg-[--surface] p-2.5">
              <p className="font-semibold text-[11px]">Frame Crop & Zoom</p>
              <label className="flex items-center justify-between text-[11px]">
                <span>Zoom ({cropScale.toFixed(2)}x)</span>
                <input
                  type="range"
                  min={1}
                  max={2.4}
                  step={0.05}
                  value={cropScale}
                  onChange={(e) => setCropScale(Number(e.target.value))}
                  className="w-32"
                />
              </label>
              <label className="flex items-center justify-between text-[11px]">
                <span>Pan X ({cropX.toFixed(2)})</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={cropX}
                  onChange={(e) => setCropX(Number(e.target.value))}
                  className="w-32"
                />
              </label>
              <label className="flex items-center justify-between text-[11px]">
                <span>Pan Y ({cropY.toFixed(2)})</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={cropY}
                  onChange={(e) => setCropY(Number(e.target.value))}
                  className="w-32"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" disabled={busy} onClick={generatePanelArt}>
                {busy ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1 h-3.5 w-3.5" />
                )}
                Generate Art
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => panelUploadRef.current?.click()}
              >
                <Upload className="mr-1 h-3.5 w-3.5" />
                Upload Art
              </Button>
              <input
                ref={panelUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadPanelArt(f);
                  e.target.value = "";
                }}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => savePanelMetadata()}
              >
                <Save className="mr-1 h-3.5 w-3.5" />
                Save Meta
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => savePanelMetadata({ approve: true })}
              >
                <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                Approve
              </Button>
            </div>

            <Button
              size="sm"
              variant="ghost"
              className="w-full"
              disabled={busy}
              onClick={runPanelQc}
            >
              <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
              Run Visual QC Check
            </Button>

            {/* Version History */}
            {(selectedPanel.assets?.length ?? 0) > 0 && (
              <div className="space-y-1.5 border-t border-[--border-subtle] pt-3">
                <p className="font-bold text-[11px] uppercase tracking-wider text-[--text-muted]">
                  Version History ({selectedPanel.assets?.length})
                </p>
                {selectedPanel.assets!.map((a) => (
                  <div
                    key={a.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-1.5 ${
                      a.isActive === 1
                        ? "border-primary bg-primary/5"
                        : "border-[--border-subtle]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {a.fileUrl && (
                        <img
                          src={uploadUrl(a.fileUrl)}
                          alt={`v${a.assetVersion}`}
                          className="h-9 w-9 rounded object-cover flex-shrink-0 border"
                        />
                      )}
                      <div className="truncate">
                        <p className="font-semibold">
                          v{a.assetVersion} · {a.sourceType}
                        </p>
                        {a.isApproved === 1 && (
                          <span className="text-[10px] text-emerald-700 font-semibold">
                            Approved
                          </span>
                        )}
                      </div>
                    </div>
                    {a.isActive !== 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => savePanelMetadata({ activateAssetId: a.id })}
                        title="Restore this version"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {inspectorMode === "text" && !selectedText && (
          <p className="text-[--text-muted]">
            Click a speech bubble or text box on the canvas (or use + Speech / + Narration / + SFX above).
          </p>
        )}

        {inspectorMode === "text" && selectedText && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Lettering Element</h3>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={deleteTextObject}
                title="Delete text element"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-500" />
              </Button>
            </div>

            <div>
              <label className="mb-1 block font-semibold">
                Dialogue / Caption / SFX Text
              </label>
              <textarea
                rows={3}
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                className="w-full rounded-lg border border-[--border-subtle] p-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold">Bubble Type</label>
                <select
                  value={textType}
                  onChange={(e) => setTextType(e.target.value as ComicTextType)}
                  className="h-8 w-full rounded border border-[--border-subtle] bg-white px-2 text-xs"
                >
                  {TEXT_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Tail Direction</label>
                <select
                  value={tailDir}
                  onChange={(e) =>
                    setTailDir(e.target.value as ComicTailDirection)
                  }
                  className="h-8 w-full rounded border border-[--border-subtle] bg-white px-2 text-xs"
                >
                  {TAIL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold">Speaker Label</label>
              <Input
                value={speakerName}
                onChange={(e) => setSpeakerName(e.target.value)}
                placeholder="Optional character name"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-semibold">Font</label>
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  className="h-8 w-full rounded border border-[--border-subtle] bg-white px-1.5 text-xs"
                >
                  <option value="comic_sans">Comic</option>
                  <option value="impact">Impact</option>
                  <option value="serif">Serif</option>
                  <option value="mono">Clean Sans</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Size (px)</label>
                <Input
                  type="number"
                  min={10}
                  max={64}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value) || 15)}
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Align</label>
                <select
                  value={textAlign}
                  onChange={(e) =>
                    setTextAlign(e.target.value as "left" | "center" | "right")
                  }
                  className="h-8 w-full rounded border border-[--border-subtle] bg-white px-1.5 text-xs"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-semibold">Fill</label>
                <input
                  type="color"
                  value={textBgColor === "transparent" ? "#ffffff" : textBgColor}
                  onChange={(e) => setTextBgColor(e.target.value)}
                  className="h-8 w-full cursor-pointer rounded border border-[--border-subtle]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Border</label>
                <input
                  type="color"
                  value={textBorderColor}
                  onChange={(e) => setTextBorderColor(e.target.value)}
                  className="h-8 w-full cursor-pointer rounded border border-[--border-subtle]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Text</label>
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  className="h-8 w-full cursor-pointer rounded border border-[--border-subtle]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center justify-between text-[11px]">
                <span>Width ({Math.round(textW * 100)}%)</span>
                <input
                  type="range"
                  min={0.08}
                  max={0.8}
                  step={0.02}
                  value={textW}
                  onChange={(e) => setTextW(Number(e.target.value))}
                  className="w-36"
                />
              </label>
              <label className="flex items-center justify-between text-[11px]">
                <span>Height ({Math.round(textH * 100)}%)</span>
                <input
                  type="range"
                  min={0.04}
                  max={0.45}
                  step={0.01}
                  value={textH}
                  onChange={(e) => setTextH(Number(e.target.value))}
                  className="w-36"
                />
              </label>
            </div>

            <Button
              size="sm"
              className="w-full"
              disabled={busy}
              onClick={saveTextObject}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" />
              Save Lettering Changes
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

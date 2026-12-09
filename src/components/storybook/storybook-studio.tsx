"use client";
/* eslint-disable @next/next/no-img-element -- private versioned upload URLs use their native dimensions */

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/language";
import { useModelStore } from "@/stores/model-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ComicStudioSkeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Globe2,
  History,
  ImagePlus,
  Loader2,
  Paintbrush,
  RefreshCw,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import type {
  StorybookBlockDTO,
  StorybookBundleDTO,
  StorybookDialogueLine,
  StorybookPanelSlot,
} from "@/lib/storybook/types";

interface DocumentSummary {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  latestPdfUrl?: string | null;
}

function isPanelSequence(block: StorybookBlockDTO) {
  return block.blockType === "panel_sequence_2" || block.blockType === "panel_sequence_3";
}

export function StorybookStudio({ projectId }: { projectId: string }) {
  const getModelConfig = useModelStore((state) => state.getModelConfig);
  const [bundle, setBundle] = useState<StorybookBundleDTO | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newLanguage, setNewLanguage] = useState<SupportedLanguage>("en");
  const [newVisualStyle, setNewVisualStyle] = useState("premium editorial graphic novel");
  const [pageSize, setPageSize] = useState<"A4" | "Letter">("A4");
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);

  const load = useCallback(
    async (bookId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const suffix = bookId ? `?bookId=${encodeURIComponent(bookId)}` : "";
        const response = await apiFetch(`/api/projects/${projectId}/storybook${suffix}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load the storybook studio");
        setBundle(data.bundle || null);
        setDocuments(data.documents || []);
        if (data.bundle?.document?.language) setNewLanguage(data.bundle.document.language);
        if (data.bundle?.document?.visualStyle) setNewVisualStyle(data.bundle.document.visualStyle);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Load failed");
      } finally {
        setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const activeBookId = bundle?.document.id;
  useEffect(() => {
    if (!showHtmlPreview || !activeBookId) return;
    let cancelled = false;
    setPreviewLoading(true);
    void apiFetch(
      `/api/projects/${projectId}/storybook/preview?bookId=${encodeURIComponent(activeBookId)}&pageSize=${pageSize}`
    )
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load HTML preview");
        return res.text();
      })
      .then((html) => {
        if (!cancelled) setPreviewHtml(html);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err instanceof Error ? err.message : "Preview failed");
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showHtmlPreview, activeBookId, pageSize, projectId]);

  const flatBlocks = useMemo(
    () => bundle?.chapters.flatMap((chapter) => chapter.blocks) ?? [],
    [bundle]
  );
  const readyArt = flatBlocks.filter((block) =>
    isPanelSequence(block)
      ? block.panelsJson.every((panel) => Boolean(panel.imageUrl))
      : block.blockType === "narration" || block.blockType === "dialogue_sequence" || Boolean(block.imageUrl)
  ).length;

  async function postAction(action: "plan" | "worlds" | "qc") {
    if (
      (action === "plan" || action === "worlds") &&
      !window.confirm("This action can call your configured AI text provider and may consume quota. Continue?")
    ) {
      return;
    }
    setBusy(action);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/storybook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          bookId: bundle?.document.id,
          language: newLanguage,
          visualStyle: newVisualStyle,
          modelConfig: getModelConfig(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `${action} failed`);
      if (action === "qc") {
        toast.success(
          data.report?.overallStatus === "passed"
            ? "Quality checks passed"
            : "Quality checks found items needing review"
        );
      } else {
        toast.success(action === "worlds" ? "World Bibles refreshed" : "New storybook plan created");
      }
      await load(data.bookId || bundle?.document.id);
    } catch (actionError) {
      toast.error(actionError instanceof Error ? actionError.message : `${action} failed`);
    } finally {
      setBusy(null);
    }
  }

  function updateDocument(field: "title" | "subtitle" | "coverCaption" | "creditsText", value: string) {
    setBundle((current) =>
      current ? { ...current, document: { ...current.document, [field]: value } } : current
    );
  }

  async function saveDocument() {
    if (!bundle) return;
    setBusy("document");
    try {
      const response = await apiFetch(`/api/projects/${projectId}/storybook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: bundle.document.id,
          title: bundle.document.title,
          subtitle: bundle.document.subtitle,
          coverCaption: bundle.document.coverCaption,
          creditsText: bundle.document.creditsText,
          language: newLanguage,
          visualStyle: newVisualStyle,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save book settings");
      toast.success("Storybook settings saved");
      await load(bundle.document.id);
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  function updateBlock(blockId: string, patch: Partial<StorybookBlockDTO>) {
    setBundle((current) =>
      current
        ? {
            ...current,
            chapters: current.chapters.map((chapter) => ({
              ...chapter,
              blocks: chapter.blocks.map((block) =>
                block.id === blockId ? { ...block, ...patch } : block
              ),
            })),
          }
        : current
    );
  }

  async function saveBlock(block: StorybookBlockDTO) {
    setBusy(`save:${block.id}`);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/storybook/blocks/${block.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: block.title,
            textContent: block.textContent,
            caption: block.caption,
            visualPrompt: block.visualPrompt,
            cameraAngle: block.cameraAngle,
            mood: block.mood,
            dialogueJson: block.dialogueJson,
            panelsJson: block.panelsJson,
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save block");
      toast.success("Editorial block saved");
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : "Block save failed");
    } finally {
      setBusy(null);
    }
  }

  async function uploadArtwork(block: StorybookBlockDTO, file: File, panelOrder?: number) {
    setBusy(`upload:${block.id}:${panelOrder || 0}`);
    try {
      const form = new FormData();
      form.set("file", file);
      if (panelOrder) form.set("panelOrder", String(panelOrder));
      const response = await apiFetch(
        `/api/projects/${projectId}/storybook/blocks/${block.id}`,
        { method: "POST", body: form }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Artwork upload failed");
      toast.success("Artwork uploaded as a new version");
      await load(bundle?.document.id);
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  }

  async function generateArtwork(block: StorybookBlockDTO, panelOrder?: number) {
    if (!bundle) return;
    if (!window.confirm("This action calls your configured image provider and may consume paid quota. Continue?")) return;
    setBusy(`generate:${block.id}:${panelOrder || 0}`);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/storybook/blocks/${block.id}/generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId: bundle.document.id,
            panelOrder,
            modelConfig: getModelConfig(),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Artwork generation failed");
      toast.success("New artwork version generated");
      await load(bundle.document.id);
    } catch (generationError) {
      toast.error(generationError instanceof Error ? generationError.message : "Generation failed");
    } finally {
      setBusy(null);
    }
  }

  async function uploadCover(file: File) {
    if (!bundle) return;
    setBusy("cover");
    try {
      const form = new FormData();
      form.set("bookId", bundle.document.id);
      form.set("file", file);
      const response = await apiFetch(`/api/projects/${projectId}/storybook/cover`, {
        method: "POST",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Cover upload failed");
      toast.success("Cover artwork updated");
      await load(bundle.document.id);
    } catch (coverError) {
      toast.error(coverError instanceof Error ? coverError.message : "Cover upload failed");
    } finally {
      setBusy(null);
    }
  }

  async function generateAiCover() {
    if (!bundle) return;
    if (!window.confirm("This action calls your configured image provider to generate cover artwork and may consume quota. Continue?")) return;
    setBusy("cover-ai");
    try {
      const response = await apiFetch(`/api/projects/${projectId}/storybook/cover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: bundle.document.id, modelConfig: getModelConfig() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI cover generation failed");
      toast.success("AI cover artwork generated");
      await load(bundle.document.id);
    } catch (coverError) {
      toast.error(coverError instanceof Error ? coverError.message : "AI cover generation failed");
    } finally {
      setBusy(null);
    }
  }

  async function restoreBlockAsset(block: StorybookBlockDTO, url: string) {
    setBusy(`restore:${block.id}`);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/storybook/blocks/${block.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl: url }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Restore failed");
      toast.success("Previous artwork version restored");
      await load(bundle?.document.id);
    } catch (restoreError) {
      toast.error(restoreError instanceof Error ? restoreError.message : "Restore failed");
    } finally {
      setBusy(null);
    }
  }

  async function exportPdf() {
    if (!bundle) return;
    setBusy("export");
    try {
      const response = await apiFetch(`/api/projects/${projectId}/storybook/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: bundle.document.id, pageSize }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "PDF export failed");
      toast.success(
        data.qualityReport?.overallStatus === "passed"
          ? "PDF exported and quality checks passed"
          : "PDF exported with quality warnings"
      );
      await load(bundle.document.id);
    } catch (exportError) {
      toast.error(exportError instanceof Error ? exportError.message : "PDF export failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <ComicStudioSkeleton />;
  }
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-28 text-center">
        <AlertCircle className="h-7 w-7 text-red-500" />
        <p className="text-sm text-[--text-muted]">{error}</p>
        <Button onClick={() => void load()}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-primary">Theory → Illustrated Edition</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[--text-primary]">Editorial Visual Storybook Studio</h1>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[--text-muted]">
            Build a readable magazine-style comic story with prose, hero art, sequential panels, captions, dialogue, and a real PDF export. Previous book versions remain preserved.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {documents.length > 0 && (
            <select
              value={bundle?.document.id || ""}
              onChange={(event) => void load(event.target.value)}
              className="select-apple !w-auto min-w-[200px] text-xs"
            >
              {documents.map((document) => (
                <option key={document.id} value={document.id}>{document.title} · {document.status}</option>
              ))}
            </select>
          )}
          <Button
            variant={showHtmlPreview ? "default" : "outline"}
            size="sm"
            className="h-[38px] rounded-xl"
            disabled={!bundle}
            onClick={() => setShowHtmlPreview((value) => !value)}
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" /> {showHtmlPreview ? "Back to Editor" : "HTML Preview"}
          </Button>
          <Button variant="outline" size="sm" className="h-[38px] rounded-xl" onClick={() => void load(bundle?.document.id)}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      <section className="bento-card p-4">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <div>
            <Label>Content Language</Label>
            <select
              value={newLanguage}
              onChange={(event) => setNewLanguage(event.target.value as SupportedLanguage)}
              className="select-apple mt-1"
            >
              {SUPPORTED_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>{language.nativeLabel}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Visual Direction</Label>
            <Input value={newVisualStyle} onChange={(event) => setNewVisualStyle(event.target.value)} className="mt-1 h-[38px] rounded-xl" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-[38px] rounded-xl" onClick={() => void postAction("worlds")} disabled={busy !== null}>
              <Sparkles className="mr-1.5 h-4 w-4" /> Build Worlds
            </Button>
            <Button className="h-[38px] rounded-xl" onClick={() => void postAction("plan")} disabled={busy !== null}>
              {busy === "plan" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <BookOpen className="mr-1.5 h-4 w-4" />}
              {bundle ? "Create New Plan" : "Create Storybook"}
            </Button>
          </div>
        </div>
      </section>

      {!bundle ? (
        <div className="rounded-3xl border border-dashed border-primary/30 bg-primary/5 px-6 py-24 text-center">
          <Paintbrush className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-4 text-lg font-bold">No editorial storybook yet</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[--text-muted]">
            Approve a Story Foundation, then create a plan. Planning uses your selected text provider; artwork can be generated or uploaded manually.
          </p>
        </div>
      ) : (
        <>
          <section className="grid gap-4 xl:grid-cols-[360px_1fr]">
            <aside className="space-y-4 rounded-2xl border border-[--border-subtle] bg-white p-4 xl:sticky xl:top-20 xl:self-start">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[--surface] p-2"><strong className="block text-lg">{bundle.chapters.length}</strong>chapters</div>
                <div className="rounded-xl bg-[--surface] p-2"><strong className="block text-lg">{flatBlocks.length}</strong>blocks</div>
                <div className="rounded-xl bg-[--surface] p-2"><strong className="block text-lg">{readyArt}/{flatBlocks.length}</strong>ready</div>
              </div>
              <div className="space-y-3">
                <div><Label>Book Title</Label><Input value={bundle.document.title} onChange={(event) => updateDocument("title", event.target.value)} /></div>
                <div><Label>Subtitle</Label><Textarea rows={2} value={bundle.document.subtitle} onChange={(event) => updateDocument("subtitle", event.target.value)} /></div>
                <div><Label>Cover Caption</Label><Textarea rows={2} value={bundle.document.coverCaption} onChange={(event) => updateDocument("coverCaption", event.target.value)} /></div>
                <div><Label>Credits</Label><Textarea rows={3} value={bundle.document.creditsText} onChange={(event) => updateDocument("creditsText", event.target.value)} /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={saveDocument} disabled={busy !== null}><Save className="mr-1.5 h-3.5 w-3.5" /> Save Book</Button>
                <label className="inline-flex h-8 cursor-pointer items-center rounded-md border border-input bg-background px-3 text-xs font-medium hover:bg-accent">
                  <Upload className="mr-1.5 h-3.5 w-3.5" /> Upload Cover
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCover(file); event.currentTarget.value = ""; }} />
                </label>
                <Button size="sm" variant="outline" onClick={() => void generateAiCover()} disabled={busy !== null}>
                  {busy === "cover-ai" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />} AI Cover
                </Button>
              </div>
              <div className="border-t border-[--border-subtle] pt-3 space-y-2">
                <div>
                  <Label className="text-[11px]">PDF Paper Format</Label>
                  <select
                    value={pageSize}
                    onChange={(event) => setPageSize(event.target.value as "A4" | "Letter")}
                    className="select-apple mt-1 text-xs"
                  >
                    <option value="A4">A4 Editorial (210 × 297 mm)</option>
                    <option value="Letter">US Letter (8.5 × 11 in)</option>
                  </select>
                </div>
                <Button className="w-full" variant="outline" onClick={() => void postAction("qc")} disabled={busy !== null}><FileCheck2 className="mr-1.5 h-4 w-4" /> Run Quality Checks</Button>
                <Button className="w-full" onClick={exportPdf} disabled={busy !== null}>{busy === "export" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />} Export Real PDF</Button>
                {bundle.document.latestPdfUrl && (
                  <a href={uploadUrl(bundle.document.latestPdfUrl)} download className="flex h-9 items-center justify-center rounded-md bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700"><Download className="mr-1.5 h-4 w-4" /> Download Latest PDF</a>
                )}
                {"overallStatus" in bundle.document.qcReportJson && (
                  <div className={`rounded-lg px-2.5 py-2 text-xs ${bundle.document.qcReportJson.overallStatus === "passed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                    <p className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> QC: {bundle.document.qcReportJson.overallStatus.replace("_", " ")}
                    </p>
                    {Array.isArray(bundle.document.qcReportJson.checks) && bundle.document.qcReportJson.checks.length > 0 && (
                      <ul className="mt-1.5 space-y-1 text-[11px] opacity-90">
                        {bundle.document.qcReportJson.checks.slice(0, 5).map((item, idx) => (
                          <li key={idx}>• {item.label}: {item.detail}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </aside>

            <div className="space-y-6">
              {showHtmlPreview ? (
                <section className="overflow-hidden rounded-3xl border border-[--border-subtle] bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-[--border-subtle] px-5 py-3 text-xs">
                    <span className="font-semibold text-[--text-primary]">Editorial Print Preview (White Magazine Paper · Exact PDF Engine)</span>
                    <button
                      type="button"
                      disabled={!previewHtml}
                      onClick={() => {
                        if (!previewHtml) return;
                        const blobUrl = URL.createObjectURL(new Blob([previewHtml], { type: "text/html" }));
                        window.open(blobUrl, "_blank", "noopener,noreferrer");
                      }}
                      className="font-semibold text-primary hover:underline disabled:opacity-40"
                    >
                      Open Full Tab
                    </button>
                  </div>
                  {previewLoading ? (
                    <div className="flex h-[880px] items-center justify-center bg-white">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : (
                    <iframe
                      title="Editorial Storybook HTML Preview"
                      srcDoc={previewHtml}
                      className="h-[880px] w-full bg-white"
                    />
                  )}
                </section>
              ) : (
                <>
                  {bundle.worlds.length > 0 && (
                    <section className="rounded-2xl border border-[--border-subtle] bg-white p-4">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.16em] text-primary">
                        <Globe2 className="h-3.5 w-3.5" /> World Bible Canon ({bundle.worlds.length})
                      </p>
                      <div className="mt-3 grid gap-2.5 md:grid-cols-2">
                        {bundle.worlds.map((world) => (
                          <div key={world.id} className="rounded-xl border border-[--border-subtle] bg-[--surface] p-3 text-xs">
                            <p className="font-bold text-[--text-primary]">{world.universeName}</p>
                            <p className="mt-1 text-[--text-secondary]">{world.landscape}</p>
                            <p className="mt-1.5 text-[11px] text-[--text-muted]">Atmosphere: {world.atmosphere} · Palette: {world.dominantColors}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <article className="relative min-h-[520px] overflow-hidden rounded-3xl bg-[#171513] text-[#fff8eb] shadow-xl">
                    {bundle.document.coverImageUrl ? <img src={uploadUrl(bundle.document.coverImageUrl)} alt="Storybook cover" className="absolute inset-0 h-full w-full object-cover opacity-55" /> : <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_35%,#b75438,#2d2825_45%,#12100f_75%)]" />}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/80" />
                    <div className="relative z-10 flex min-h-[520px] flex-col justify-between p-8 lg:p-12">
                      <div><p className="text-[10px] font-bold uppercase tracking-[.28em] text-orange-200">ZAM Original Illustrated Story</p><h2 className="mt-4 max-w-4xl font-display text-5xl font-black uppercase leading-[.85] lg:text-7xl">{bundle.document.title}</h2><p className="mt-5 max-w-xl text-sm leading-relaxed text-orange-50/85">{bundle.document.subtitle}</p></div>
                      <p className="border-t border-white/40 pt-4 text-xs italic text-white/80">{bundle.document.coverCaption}</p>
                    </div>
                  </article>

                  {bundle.chapters.map((chapter) => (
                    <section key={chapter.id} className="space-y-4">
                      <div className="grid min-h-60 grid-cols-[110px_1fr] items-center gap-6 rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
                        <span className="font-display text-8xl font-black leading-none text-[#c43f28]">{String(chapter.chapterOrder).padStart(2, "0")}</span>
                        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c43f28]">Chapter {chapter.chapterOrder}</p><h2 className="mt-2 font-display text-4xl font-black uppercase leading-none text-stone-900">{chapter.heading}</h2><p className="mt-4 max-w-2xl font-serif text-sm leading-relaxed text-stone-700">{chapter.summary}</p></div>
                      </div>
                      {chapter.blocks.map((block) => (
                        <BlockEditor key={block.id} block={block} busy={busy} onChange={(patch) => updateBlock(block.id, patch)} onSave={() => void saveBlock(block)} onUpload={(file, panelOrder) => void uploadArtwork(block, file, panelOrder)} onGenerate={(panelOrder) => void generateArtwork(block, panelOrder)} onRestore={(url) => void restoreBlockAsset(block, url)} />
                      ))}
                    </section>
                  ))}
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function BlockEditor({
  block,
  busy,
  onChange,
  onSave,
  onUpload,
  onGenerate,
  onRestore,
}: {
  block: StorybookBlockDTO;
  busy: string | null;
  onChange: (patch: Partial<StorybookBlockDTO>) => void;
  onSave: () => void;
  onUpload: (file: File, panelOrder?: number) => void;
  onGenerate: (panelOrder?: number) => void;
  onRestore: (url: string) => void;
}) {
  const panels = isPanelSequence(block) ? block.panelsJson : [];
  function updatePanel(panelOrder: number, patch: Partial<StorybookPanelSlot>) {
    onChange({ panelsJson: block.panelsJson.map((panel) => panel.panelOrder === panelOrder ? { ...panel, ...patch } : panel) });
  }
  function updateDialogue(index: number, text: string) {
    const dialogueJson: StorybookDialogueLine[] = block.dialogueJson.map((line, lineIndex) => lineIndex === index ? { ...line, text } : line);
    onChange({ dialogueJson });
  }
  return (
    <article className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
      <div className="grid lg:grid-cols-[1fr_310px]">
        <div className="p-5 lg:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="rounded-full bg-stone-900 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">{block.blockType.replaceAll("_", " ")}</span><span className="text-[10px] text-stone-500">{block.status} · {block.qualityStatus}</span></div>
          <Input value={block.title} onChange={(event) => onChange({ title: event.target.value })} placeholder="Editorial heading" className="mt-4 border-0 bg-transparent px-0 font-display text-2xl font-black uppercase shadow-none focus-visible:ring-0" />
          <Textarea value={block.textContent} onChange={(event) => onChange({ textContent: event.target.value })} placeholder="Reader-facing narration" rows={5} className="mt-2 border-stone-200 bg-white/60 font-serif text-sm leading-relaxed" />
          {panels.length > 0 ? (
            <div className={`mt-5 grid gap-3 ${panels.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
              {panels.map((panel) => (
                <figure key={panel.panelOrder} className="overflow-hidden rounded-xl border-4 border-stone-900 bg-stone-800">
                  <div className="aspect-[3/4]">{panel.imageUrl ? <img src={uploadUrl(panel.imageUrl)} alt={panel.caption} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs font-bold tracking-wider text-stone-300">PANEL {panel.panelOrder} ART</div>}</div>
                  <div className="space-y-2 bg-white p-2"><Textarea rows={2} value={panel.caption} onChange={(event) => updatePanel(panel.panelOrder, { caption: event.target.value })} className="text-xs" /><div className="flex gap-1"><label className="inline-flex h-7 flex-1 cursor-pointer items-center justify-center rounded border text-[10px] font-semibold"><Upload className="mr-1 h-3 w-3" /> Upload<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file, panel.panelOrder); event.currentTarget.value = ""; }} /></label><Button size="sm" className="h-7 flex-1 text-[10px]" onClick={() => onGenerate(panel.panelOrder)} disabled={busy !== null}><Sparkles className="mr-1 h-3 w-3" /> Generate</Button></div></div>
                </figure>
              ))}
            </div>
          ) : block.blockType !== "narration" && block.blockType !== "dialogue_sequence" ? (
            <div className="mt-5 overflow-hidden rounded-xl bg-stone-800">
              <div className="aspect-[16/10]">{block.imageUrl ? <img src={uploadUrl(block.imageUrl)} alt={block.caption} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs font-bold tracking-wider text-stone-300">EDITORIAL ARTWORK PENDING</div>}</div>
              <div className="flex gap-2 bg-white p-3"><label className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-md border text-xs font-semibold"><ImagePlus className="mr-1.5 h-3.5 w-3.5" /> Upload Artwork<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.currentTarget.value = ""; }} /></label><Button size="sm" className="flex-1" onClick={() => onGenerate()} disabled={busy !== null}><Sparkles className="mr-1.5 h-3.5 w-3.5" /> Generate Art</Button></div>
            </div>
          ) : null}
          <Textarea value={block.caption} onChange={(event) => onChange({ caption: event.target.value })} placeholder="Italic image caption" rows={2} className="mt-4 text-xs italic" />
          {block.dialogueJson.map((line, index) => <div key={`${line.speaker}-${index}`} className="mt-2 flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3 py-2 text-xs"><strong>{line.speaker || "Caption"}:</strong><input value={line.text} onChange={(event) => updateDialogue(index, event.target.value)} className="min-w-0 flex-1 bg-transparent outline-none" /></div>)}
        </div>
        <aside className="border-t border-stone-200 bg-white/70 p-5 lg:border-l lg:border-t-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Pure Artwork Prompt</p>
          <Textarea value={block.visualPrompt} onChange={(event) => onChange({ visualPrompt: event.target.value })} rows={10} className="mt-2 text-xs" />
          <div className="mt-3 grid grid-cols-2 gap-2"><Input value={block.cameraAngle} onChange={(event) => onChange({ cameraAngle: event.target.value })} placeholder="Camera" className="text-xs" /><Input value={block.mood} onChange={(event) => onChange({ mood: event.target.value })} placeholder="Mood" className="text-xs" /></div>
          <Button className="mt-4 w-full" variant="outline" size="sm" onClick={onSave} disabled={busy !== null}>{busy === `save:${block.id}` ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />} Save Block</Button>
          {block.versionsJson.length > 0 && (
            <div className="mt-4 border-t border-stone-200 pt-3">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">
                <History className="h-3 w-3" /> Artwork History ({block.versionsJson.length})
              </p>
              <div className="mt-2 space-y-1.5">
                {block.versionsJson.slice(-3).reverse().map((item, idx) => (
                  <button
                    key={`${item.imageUrl}-${idx}`}
                    type="button"
                    onClick={() => onRestore(item.imageUrl)}
                    disabled={busy !== null}
                    className="flex w-full items-center justify-between rounded border border-stone-200 px-2 py-1 text-left text-[10px] text-stone-600 hover:bg-stone-50"
                  >
                    <span className="truncate">v{item.version} · {item.sourceType} · {item.modelProvider || "manual"}</span>
                    <span className="font-semibold text-primary">Restore</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="mt-3 text-[10px] leading-relaxed text-stone-500">Dialogue and captions are rendered by the layout engine, never baked into artwork prompts.</p>
        </aside>
      </div>
    </article>
  );
}

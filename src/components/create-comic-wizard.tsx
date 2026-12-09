"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/language";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";

type WizardPhase =
  | "idle"
  | "validating"
  | "creating"
  | "analyzing"
  | "expanding"
  | "ready"
  | "error";

const STYLE_OPTIONS = [
  { value: "modern editorial comic", label: "Modern Editorial Comic" },
  { value: "american_comic", label: "Classic Superhero Comic Ink" },
  { value: "cinematic_noir", label: "Cinematic Painted Graphic Novel" },
  { value: "anime_manga", label: "Clean Manga Lineart" },
  { value: "indie_watercolor", label: "Illustrated Watercolor Fantasy" },
];

const LENGTH_OPTIONS = [
  { value: "short_issue", label: "Short Issue (3 chapters)" },
  { value: "medium_issue", label: "Standard Graphic Novel (4 chapters)" },
  { value: "epic_arc", label: "Epic Multi-Chapter Arc (5 chapters)" },
];

const SAMPLE_THEORY =
  "Two universes are approaching collision. A powerful hero team from Universe Y plans to destroy Universe X to save their own world. A young protector discovers their secret plan and refuses to let Earth die.";

export function CreateComicWizard({
  defaultOpen = true,
}: {
  defaultOpen?: boolean;
}) {
  const t = useTranslations("storybook");
  const router = useRouter();
  const locale = useLocale();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const textGuard = useModelGuard("text");

  const [expanded, setExpanded] = useState(defaultOpen);
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [language, setLanguage] = useState<SupportedLanguage>(
    locale === "te" || locale === "hi-Latn" ? locale : "en"
  );
  const [visualStyle, setVisualStyle] = useState("modern editorial comic");
  const [storyLength, setStoryLength] = useState("medium_issue");
  const [refFile, setRefFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<WizardPhase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBusy =
    phase === "validating" ||
    phase === "creating" ||
    phase === "analyzing" ||
    phase === "expanding";

  const phaseLabel: Record<WizardPhase, string> = {
    idle: t("generateStoryBtn"),
    validating: "Validating idea & AI providers...",
    creating: "Creating comic project...",
    analyzing: "Understanding universes & characters...",
    expanding: "Expanding narrative story foundation...",
    ready: "Story ready! Opening studio...",
    error: "Retry Generate Story",
  };

  async function handleGenerateStory(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setPhase("validating");

    const trimmedIdea = idea.trim();
    if (trimmedIdea.length < 10) {
      setPhase("error");
      setErrorMsg("Please enter at least a short 1-3 line story idea or theory.");
      return;
    }

    if (!textGuard()) {
      setPhase("idle");
      return;
    }

    const effectiveTitle =
      title.trim() ||
      trimmedIdea.split(/[.!?\n]/)[0].slice(0, 48).trim() ||
      "Untitled Comic";

    let createdProjectId = "";
    try {
      setPhase("creating");
      const createRes = await apiFetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: effectiveTitle,
          creationMode: "theory_to_comic",
          language,
        }),
      });
      const proj = await createRes.json();
      if (!createRes.ok || !proj?.id) {
        throw new Error(proj?.error || "Could not create comic project.");
      }
      createdProjectId = proj.id;

      // Save Theory + Language
      const theoryRes = await apiFetch(`/api/projects/${createdProjectId}/theory`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: effectiveTitle,
          rawTheory: trimmedIdea,
          language,
          visualStyle,
          storyLength,
          requireTheory: true,
        }),
      });
      if (!theoryRes.ok) {
        const err = await theoryRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save story theory.");
      }

      // Optional Reference Upload (attach cleanly to project mood board if supplied)
      if (refFile) {
        const fd = new FormData();
        fd.append("file", refFile);
        fd.append("caption", "Initial inspiration reference");
        await apiFetch(`/api/projects/${createdProjectId}/mood-board/upload`, {
          method: "POST",
          body: fd,
        }).catch(() => null);
      }

      // Stage 1: Analyze Theory & Extract Facts/Entities
      setPhase("analyzing");
      const analyzeRes = await apiFetch(
        `/api/projects/${createdProjectId}/theory/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modelConfig: getModelConfig() }),
        }
      );
      if (!analyzeRes.ok) {
        const err = await analyzeRes.json().catch(() => ({}));
        throw new Error(
          err.error || "AI Theory analysis failed. You can open the project to retry."
        );
      }

      // Stage 2: Generate Initial Creative Suggestions (best effort, non-blocking)
      await apiFetch(`/api/projects/${createdProjectId}/theory/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelConfig: getModelConfig() }),
      }).catch(() => null);

      // Stage 3: Expand Cohesive Story Foundation
      setPhase("expanding");
      const storyRes = await apiFetch(
        `/api/projects/${createdProjectId}/theory/story`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modelConfig: getModelConfig() }),
        }
      );
      if (!storyRes.ok) {
        const err = await storyRes.json().catch(() => ({}));
        throw new Error(
          err.error || "Story expansion failed. Open your project to retry cleanly."
        );
      }

      setPhase("ready");
      toast.success("Story expanded! Review suggestions and approve your narrative.");
      router.push(`/${locale}/project/${createdProjectId}/theory`);
    } catch (err) {
      setPhase("error");
      const msg = err instanceof Error ? err.message : "Generation failed.";
      setErrorMsg(
        createdProjectId
          ? `${msg} (Your draft was saved — reload or open "${effectiveTitle}" below to continue.)`
          : msg
      );
      toast.error(msg);
      if (createdProjectId) {
        router.refresh();
      }
    }
  }

  return (
    <section className="bento-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[--border-subtle] bg-[#F7F8FA]/60 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-white shadow-xs">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold tracking-tight text-[--text-primary] sm:text-xl">
              {t("createTitle")}
            </h1>
            <p className="text-xs text-[--text-secondary]">{t("createSubtitle")}</p>
          </div>
        </div>

        <Button
          type="button"
          variant={expanded ? "ghost" : "default"}
          size="sm"
          className="shrink-0 rounded-xl"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? (
            <>
              <ChevronUp className="mr-1.5 h-4 w-4" /> Collapse
            </>
          ) : (
            <>
              <Sparkles className="mr-1.5 h-4 w-4" /> {t("createTitle")}{" "}
              <ChevronDown className="ml-1.5 h-4 w-4" />
            </>
          )}
        </Button>
      </div>

      {expanded && (
        <form onSubmit={handleGenerateStory} className="space-y-4 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="wizard-comic-title">{t("comicTitleLabel")}</Label>
              <Input
                id="wizard-comic-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("comicTitlePlaceholder")}
                className="mt-1.5"
                disabled={isBusy}
              />
            </div>

            <div>
              <Label htmlFor="wizard-comic-lang">{t("languageLabel")}</Label>
              <select
                id="wizard-comic-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                disabled={isBusy}
                className="select-apple mt-1.5"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="wizard-comic-idea">{t("ideaLabel")}</Label>
              <button
                type="button"
                onClick={() => setIdea(SAMPLE_THEORY)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                disabled={isBusy}
              >
                <Wand2 className="h-3 w-3" /> Try 3-Line Example
              </button>
            </div>
            <Textarea
              id="wizard-comic-idea"
              rows={4}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder={t("ideaPlaceholder")}
              className="mt-1.5 text-sm leading-relaxed"
              disabled={isBusy}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="wizard-style">{t("styleLabel")}</Label>
              <select
                id="wizard-style"
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                disabled={isBusy}
                className="select-apple mt-1.5"
              >
                {STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="wizard-length">{t("lengthLabel")}</Label>
              <select
                id="wizard-length"
                value={storyLength}
                onChange={(e) => setStoryLength(e.target.value)}
                disabled={isBusy}
                className="select-apple mt-1.5"
              >
                {LENGTH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label>{t("referenceUploadLabel")}</Label>
              <label className="mt-1.5 flex h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-input px-3 text-xs text-[--text-muted] hover:bg-[--surface]">
                <ImagePlus className="h-4 w-4 flex-shrink-0 text-primary" />
                <span className="truncate">
                  {refFile ? refFile.name : "Upload character / mood image"}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={isBusy}
                  onChange={(e) => setRefFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-[--text-muted]">
              Pipeline: Idea → Creative Suggestions → Expanded Story → Character Sheets → Illustrated Storybook PDF
            </p>
            <Button type="submit" disabled={isBusy} className="min-w-[210px]">
              {isBusy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              {phaseLabel[phase]}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

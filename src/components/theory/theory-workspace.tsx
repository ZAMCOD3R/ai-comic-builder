"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { useModelStore } from "@/stores/model-store";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/language";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Sparkles,
  Save,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Globe2,
  Users,
  Shield,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import type {
  TheoryAnalysisPayload,
  TheoryInputRecord,
  WorkflowStatusSummary,
} from "@/lib/theory/types";
import type { CreativeSuggestionItem } from "@/lib/storybook/types";

const GENRE_OPTIONS = [
  "superhero",
  "science_fiction",
  "fantasy",
  "mystery",
  "action",
  "horror",
  "drama",
  "adventure",
];

const TONE_OPTIONS = [
  "cinematic",
  "dark",
  "emotional",
  "suspenseful",
  "epic",
  "humorous",
];

const VISUAL_STYLES = [
  "modern editorial comic",
  "american_comic",
  "cinematic_noir",
  "manga",
  "realistic_comic",
  "graphic_novel",
  "stylized_illustration",
  "indie_watercolor",
];

const STORY_LENGTHS = [
  "short_issue",
  "medium_issue",
  "multi_issue_arc",
];

interface TheoryWorkspaceProps {
  projectId: string;
  initialTitle: string;
  initialTheory: TheoryInputRecord | null;
  initialAnalysis: (TheoryAnalysisPayload & { id?: string }) | null;
  initialWorkflow: WorkflowStatusSummary | null;
  onWorkflowUpdate: (wf: WorkflowStatusSummary) => void;
}

export function TheoryWorkspace({
  projectId,
  initialTitle,
  initialTheory,
  initialAnalysis,
  initialWorkflow,
  onWorkflowUpdate,
}: TheoryWorkspaceProps) {
  const router = useRouter();
  const locale = useLocale();
  const getModelConfig = useModelStore((s) => s.getModelConfig);

  const [title, setTitle] = useState(initialTheory?.title || initialTitle || "");
  const [rawTheory, setRawTheory] = useState(initialTheory?.rawTheory || "");
  const [genre, setGenre] = useState(initialTheory?.genre || "superhero");
  const [tone, setTone] = useState(initialTheory?.tone || "cinematic");
  const [visualStyle, setVisualStyle] = useState(
    initialTheory?.visualStyle || "american_comic"
  );
  const [storyLength, setStoryLength] = useState(
    initialTheory?.storyLength || "medium_issue"
  );
  const [language, setLanguage] = useState<SupportedLanguage>(
    initialTheory?.language || "en"
  );
  const [universeNotes, setUniverseNotes] = useState(
    initialTheory?.universeNotes || ""
  );
  const [characterNotes, setCharacterNotes] = useState(
    initialTheory?.characterNotes || ""
  );
  const [additionalInstructions, setAdditionalInstructions] = useState(
    initialTheory?.additionalInstructions || ""
  );
  const [showOptionalNotes, setShowOptionalNotes] = useState(
    Boolean(
      initialTheory?.universeNotes ||
        initialTheory?.characterNotes ||
        initialTheory?.additionalInstructions
    )
  );

  const [saveState, setSaveState] = useState<"saved" | "unsaved" | "saving" | "error">(
    "saved"
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingStory, setGeneratingStory] = useState(false);
  const [analysis, setAnalysis] = useState<(TheoryAnalysisPayload & { id?: string }) | null>(
    initialAnalysis
  );
  const [workflow, setWorkflow] = useState<WorkflowStatusSummary | null>(
    initialWorkflow
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<CreativeSuggestionItem[]>(
    Array.isArray(initialAnalysis?.creativeSuggestions)
      ? initialAnalysis.creativeSuggestions
      : []
  );
  const [suggestionBusy, setSuggestionBusy] = useState<"generate" | "save" | "apply" | null>(null);

  const lastSavedSnapshotRef = useRef(
    JSON.stringify({
      title: initialTheory?.title || initialTitle || "",
      rawTheory: initialTheory?.rawTheory || "",
      genre: initialTheory?.genre || "superhero",
      tone: initialTheory?.tone || "cinematic",
      visualStyle: initialTheory?.visualStyle || "american_comic",
      storyLength: initialTheory?.storyLength || "medium_issue",
      language: initialTheory?.language || "en",
      universeNotes: initialTheory?.universeNotes || "",
      characterNotes: initialTheory?.characterNotes || "",
      additionalInstructions: initialTheory?.additionalInstructions || "",
    })
  );
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onWorkflowUpdateRef = useRef(onWorkflowUpdate);
  useEffect(() => {
    onWorkflowUpdateRef.current = onWorkflowUpdate;
  }, [onWorkflowUpdate]);

  const saveTheoryDraft = useCallback(
    async (explicit = false) => {
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current);
        autosaveTimer.current = null;
      }
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await apiFetch(`/api/projects/${projectId}/theory`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim() || initialTitle,
            rawTheory,
            genre,
            tone,
            visualStyle,
            storyLength,
            language,
            universeNotes,
            characterNotes,
            additionalInstructions,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Failed to save draft");
        }
        const data = await res.json();
        lastSavedSnapshotRef.current = JSON.stringify({
          title,
          rawTheory,
          genre,
          tone,
          visualStyle,
          storyLength,
          language,
          universeNotes,
          characterNotes,
          additionalInstructions,
        });
        setSaveState("saved");
        if (data.workflow) {
          setWorkflow(data.workflow);
          onWorkflowUpdateRef.current(data.workflow);
        }
        if (explicit) toast.success("Theory saved");
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to save draft";
        setSaveState("error");
        setSaveError(msg);
        if (explicit) toast.error(msg);
        return false;
      }
    },
    [
      additionalInstructions,
      characterNotes,
      genre,
      initialTitle,
      language,
      projectId,
      rawTheory,
      storyLength,
      title,
      tone,
      universeNotes,
      visualStyle,
    ]
  );

  const saveDraftRef = useRef(saveTheoryDraft);
  useEffect(() => {
    saveDraftRef.current = saveTheoryDraft;
  }, [saveTheoryDraft]);

  // Debounced autosave — runs only when form fields differ from last persisted snapshot (StrictMode-safe)
  useEffect(() => {
    const currentSnapshot = JSON.stringify({
      title,
      rawTheory,
      genre,
      tone,
      visualStyle,
      storyLength,
      language,
      universeNotes,
      characterNotes,
      additionalInstructions,
    });
    if (currentSnapshot === lastSavedSnapshotRef.current) {
      return;
    }
    setSaveState("unsaved");
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      void saveDraftRef.current(false);
    }, 1200);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [
    title,
    rawTheory,
    genre,
    tone,
    visualStyle,
    storyLength,
    language,
    universeNotes,
    characterNotes,
    additionalInstructions,
  ]);

  async function handleAnalyze() {
    setValidationError(null);
    if (!rawTheory.trim()) {
      setValidationError("Please enter your story theory or concept before analyzing.");
      return;
    }
    const ok = await saveTheoryDraft(false);
    if (!ok) return;

    setAnalyzing(true);
    try {
      const config = getModelConfig();
      const res = await apiFetch(`/api/projects/${projectId}/theory/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelConfig: config }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Theory analysis failed");
      }
      setAnalysis({ ...data.parsed, id: data.analysis?.id });
      setSuggestions([]);
      if (data.workflow) {
        setWorkflow(data.workflow);
        onWorkflowUpdate(data.workflow);
      }
      toast.success("Theory analysis completed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Theory analysis failed");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerateStory() {
    setGeneratingStory(true);
    try {
      const config = getModelConfig();
      const res = await apiFetch(`/api/projects/${projectId}/theory/story`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelConfig: config }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Story Foundation generation failed");
      }
      if (data.workflow) {
        setWorkflow(data.workflow);
        onWorkflowUpdate(data.workflow);
      }
      toast.success("Story Foundation generated");
      router.push(`/${locale}/project/${projectId}/theory/story`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Story generation failed"
      );
    } finally {
      setGeneratingStory(false);
    }
  }

  async function generateSuggestions() {
    setSuggestionBusy("generate");
    try {
      const res = await apiFetch(`/api/projects/${projectId}/theory/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate", modelConfig: getModelConfig() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Suggestion generation failed");
      setSuggestions(data.suggestions || []);
      toast.success("Creative suggestions ready");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suggestion generation failed");
    } finally {
      setSuggestionBusy(null);
    }
  }

  async function saveSuggestions(next = suggestions) {
    setSuggestionBusy("save");
    try {
      const res = await apiFetch(`/api/projects/${projectId}/theory/suggestions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggestions: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save suggestions");
      setSuggestions(data.suggestions || next);
      toast.success("Suggestion decisions saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save suggestions");
    } finally {
      setSuggestionBusy(null);
    }
  }

  async function applySuggestions() {
    setSuggestionBusy("apply");
    try {
      const saveRes = await apiFetch(`/api/projects/${projectId}/theory/suggestions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggestions }),
      });
      if (!saveRes.ok) throw new Error("Could not save suggestion decisions");
      const res = await apiFetch(`/api/projects/${projectId}/theory/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apply", modelConfig: getModelConfig() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not apply suggestions");
      toast.success("Accepted ideas merged into a new Story Foundation version");
      router.push(`/${locale}/project/${projectId}/theory/story`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not apply suggestions");
    } finally {
      setSuggestionBusy(null);
    }
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header + Save Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[--text-primary]">
            Theory Studio — Concept & Narrative Intelligence
          </h2>
          <p className="mt-1 text-xs text-[--text-muted]">
            Write in English, Telugu, or Roman Hindi and lock the content language before generation.
            AI will analyze universes, factions, motivations, and conflicts while keeping your core canon intact.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-medium ${
              saveState === "error"
                ? "text-red-600"
                : saveState === "saving"
                  ? "text-amber-600"
                  : saveState === "unsaved"
                    ? "text-amber-600"
                    : "text-emerald-600"
            }`}
          >
            {saveState === "saving"
              ? "Saving..."
              : saveState === "unsaved"
                ? "Unsaved changes"
                : saveState === "error"
                  ? "Save failed"
                  : "Saved"}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void saveTheoryDraft(true)}
            disabled={saveState === "saving"}
            className="gap-1.5"
          >
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </Button>
          <Button
            size="sm"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="gap-1.5"
          >
            {analyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {analyzing ? "Analyzing..." : "Analyze Theory"}
          </Button>
        </div>
      </div>

      {saveError && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          <span>{saveError}</span>
          <Button size="sm" variant="outline" onClick={() => void saveTheoryDraft(true)}>
            Retry Save
          </Button>
        </div>
      )}

      {validationError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          {validationError}
        </div>
      )}

      {workflow?.hasApprovedStory && workflow.theoryIsStaleComparedToAnalysis && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          <span>
            You edited your theory after the last analysis. Your previously approved Story Foundation remains safely preserved until you regenerate and re-approve a new version.
          </span>
        </div>
      )}

      {/* Primary Theory Form */}
      <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="theory-title">Comic / Project Title</Label>
            <Input
              id="theory-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Multiverse Incursion: Web & Claw"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="theory-language">Content Language</Label>
            <select
              id="theory-language"
              value={language}
              onChange={(event) => setLanguage(event.target.value as SupportedLanguage)}
              className="select-apple"
            >
              {SUPPORTED_LANGUAGES.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.nativeLabel} — {option.example}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[--text-muted]">
              Story prose, chapter headings, captions, and dialogue follow this language. Proper names stay intact.
            </p>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="raw-theory">
              Theory / Concept <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="raw-theory"
              value={rawTheory}
              onChange={(e) => setRawTheory(e.target.value)}
              rows={8}
              className="min-h-[190px] text-sm leading-relaxed"
              placeholder="Describe your comic theory, multiverse crossover, original world, character conflicts, moral dilemmas, or emotional moments..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="theory-genre">Genre</Label>
            <select
              id="theory-genre"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="select-apple"
            >
              {GENRE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
                </option>
              ))}
              {!GENRE_OPTIONS.includes(genre) && <option value={genre}>{genre}</option>}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="theory-tone">Tone</Label>
            <select
              id="theory-tone"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="select-apple"
            >
              {TONE_OPTIONS.map((tOpt) => (
                <option key={tOpt} value={tOpt}>
                  {tOpt.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
                </option>
              ))}
              {!TONE_OPTIONS.includes(tone) && <option value={tone}>{tone}</option>}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="theory-visual-style">Visual Style</Label>
            <select
              id="theory-visual-style"
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="select-apple"
            >
              {VISUAL_STYLES.map((vs) => (
                <option key={vs} value={vs}>
                  {vs.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
                </option>
              ))}
              {!VISUAL_STYLES.includes(visualStyle) && (
                <option value={visualStyle}>
                  {visualStyle.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
                </option>
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="theory-length">Story Length</Label>
            <select
              id="theory-length"
              value={storyLength}
              onChange={(e) => setStoryLength(e.target.value)}
              className="select-apple"
            >
              {STORY_LENGTHS.map((len) => (
                <option key={len} value={len}>
                  {len.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional Notes Accordion */}
        <div className="border-t border-[--border-subtle] pt-3">
          <button
            type="button"
            onClick={() => setShowOptionalNotes((v) => !v)}
            className="flex items-center gap-2 text-xs font-semibold text-[--text-secondary] hover:text-[--text-primary]"
          >
            {showOptionalNotes ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            Optional World, Character & Custom Creative Notes
          </button>

          {showOptionalNotes && (
            <div className="mt-3 grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="universe-notes">Universe Notes</Label>
                <Textarea
                  id="universe-notes"
                  value={universeNotes}
                  onChange={(e) => setUniverseNotes(e.target.value)}
                  rows={3}
                  placeholder="Optional rules for universes, timelines, or physics..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="character-notes">Character Preferences</Label>
                <Textarea
                  id="character-notes"
                  value={characterNotes}
                  onChange={(e) => setCharacterNotes(e.target.value)}
                  rows={3}
                  placeholder="Costume era, age, moral stance, or key alliances..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="extra-instructions">Additional Instructions</Label>
                <Textarea
                  id="extra-instructions"
                  value={additionalInstructions}
                  onChange={(e) => setAdditionalInstructions(e.target.value)}
                  rows={3}
                  placeholder="Custom visual style overrides or dialogue constraints..."
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Structured Theory Analysis View */}
      {analysis && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-sm font-bold text-[--text-primary]">
                  Structured Theory Analysis Ready
                </h3>
                <p className="text-xs text-[--text-muted]">
                  Review universes, characters, conflicts, and canon vs AI suggestions below before generating your Story Foundation.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {workflow?.hasStoryDraft && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    router.push(`/${locale}/project/${projectId}/theory/story`)
                  }
                  className="gap-1.5"
                >
                  Open Story Foundation
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                size="sm"
                onClick={handleGenerateStory}
                disabled={generatingStory}
                className="gap-1.5"
              >
                {generatingStory ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5" />
                )}
                {generatingStory
                  ? "Generating Story..."
                  : "Generate Story Foundation"}
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/45 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-900">
                  <Lightbulb className="h-4 w-4" />
                  Creative Partner Suggestions
                </h4>
                <p className="mt-1 text-xs text-amber-800/80">
                  AI proposals stay separate from your canon until you accept and merge them into a new story version.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={generateSuggestions}
                  disabled={suggestionBusy !== null}
                >
                  {suggestionBusy === "generate" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  {suggestions.length ? "Regenerate" : "Generate Suggestions"}
                </Button>
                {suggestions.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void saveSuggestions()}
                    disabled={suggestionBusy !== null}
                  >
                    Save Decisions
                  </Button>
                )}
                {suggestions.some((item) => item.status === "accepted" || item.status === "edited") && (
                  <Button size="sm" onClick={applySuggestions} disabled={suggestionBusy !== null}>
                    {suggestionBusy === "apply" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Apply Accepted Ideas
                  </Button>
                )}
              </div>
            </div>
            {suggestions.length > 0 && (
              <div className="grid gap-3 lg:grid-cols-2">
                {suggestions.map((suggestion) => (
                  <div
                    key={suggestion.id}
                    className={`rounded-xl border bg-white p-3 ${
                      suggestion.status === "accepted" || suggestion.status === "edited"
                        ? "border-emerald-300"
                        : suggestion.status === "rejected"
                          ? "border-red-200 opacity-70"
                          : "border-amber-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                          {suggestion.category}
                        </p>
                        <p className="text-sm font-semibold text-[--text-primary]">{suggestion.title}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-7 w-7"
                          title="Accept suggestion"
                          onClick={() =>
                            setSuggestions((items) =>
                              items.map((item) =>
                                item.id === suggestion.id ? { ...item, status: "accepted" } : item
                              )
                            )
                          }
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-7 w-7"
                          title="Reject suggestion"
                          onClick={() =>
                            setSuggestions((items) =>
                              items.map((item) =>
                                item.id === suggestion.id ? { ...item, status: "rejected" } : item
                              )
                            )
                          }
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <Textarea
                      className="mt-2 min-h-20 text-xs"
                      value={suggestion.description}
                      onChange={(event) =>
                        setSuggestions((items) =>
                          items.map((item) =>
                            item.id === suggestion.id
                              ? { ...item, description: event.target.value, status: "edited" }
                              : item
                          )
                        )
                      }
                    />
                    <p className="mt-2 text-[11px] text-[--text-muted]">{suggestion.rationale}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Premise & Main Conflict */}
            <div className="rounded-2xl border border-[--border-subtle] bg-white p-4 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[--text-muted]">
                Premise & Central Conflict
              </h4>
              <p className="text-sm text-[--text-primary]">{analysis.premise}</p>
              <div className="rounded-xl bg-[--surface] p-3 text-xs text-[--text-secondary]">
                <span className="font-semibold text-[--text-primary]">
                  Main Conflict:{" "}
                </span>
                {analysis.mainConflict}
              </div>
              {analysis.themes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {analysis.themes.map((th, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
                    >
                      {th}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Distinct Universes */}
            <div className="rounded-2xl border border-[--border-subtle] bg-white p-4 space-y-3">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[--text-muted]">
                <Globe2 className="h-3.5 w-3.5" />
                Fictional Universes ({analysis.universes.length})
              </h4>
              <div className="space-y-2">
                {analysis.universes.map((u, i) => (
                  <div
                    key={u.id || i}
                    className="rounded-xl border border-[--border-subtle] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[--text-primary]">
                        {u.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          u.source === "user_stated"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {u.source === "user_stated" ? "User Canon" : "AI Suggestion"}
                      </span>
                    </div>
                    <p className="text-[--text-secondary]">{u.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Identified Characters & Roles */}
            <div className="rounded-2xl border border-[--border-subtle] bg-white p-4 space-y-3">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[--text-muted]">
                <Users className="h-3.5 w-3.5" />
                Characters & Roles ({analysis.entities.length})
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {analysis.entities.map((ent, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[--border-subtle] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[--text-primary]">
                        {ent.name}
                        {ent.aliases.length > 0 && (
                          <span className="ml-1.5 font-normal text-[--text-muted]">
                            ({ent.aliases.join(", ")})
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                          {ent.universe || "Primary"}
                        </span>
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                          {ent.role.replace(/_/g, " ")}
                        </span>
                      </div>
                    </div>
                    {ent.motivation && (
                      <p className="text-[--text-secondary]">{ent.motivation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* User Canon vs AI Creative Proposals */}
            <div className="rounded-2xl border border-[--border-subtle] bg-white p-4 space-y-3">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[--text-muted]">
                <Shield className="h-3.5 w-3.5" />
                User Facts vs AI Editable Suggestions
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-1.5">
                  <p className="font-semibold text-emerald-800">
                    Established User Facts
                  </p>
                  {analysis.userFacts.length === 0 ? (
                    <p className="text-emerald-700/70">Derived directly from theory.</p>
                  ) : (
                    <ul className="list-disc pl-4 space-y-1 text-emerald-900">
                      {analysis.userFacts.map((f, i) => (
                        <li key={i}>{f.item}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                  <p className="font-semibold text-slate-800">
                    AI Editable Suggestions
                  </p>
                  {analysis.aiSuggestions.length === 0 ? (
                    <p className="text-slate-500">No unprompted changes proposed.</p>
                  ) : (
                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {analysis.aiSuggestions.map((s, i) => (
                        <li key={i}>{s.item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

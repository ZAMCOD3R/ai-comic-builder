"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  RotateCcw,
  AlertTriangle,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  StoryPlotBeat,
  StoryStructure,
  StoryVisualDirection,
  WorkflowStatusSummary,
} from "@/lib/theory/types";

export interface StoryVersionRow {
  id: string;
  versionNum: number;
  label: string;
  status: "draft" | "approved" | "superseded";
  title: string;
  logline: string;
  premise: string;
  synopsis: string;
  storyWorld: string;
  centralConflict: string;
  characterMotivations: Array<{
    character: string;
    universe: string;
    goal: string;
    internalConflict: string;
    source: "user_stated" | "ai_suggested";
  }>;
  storyStructure: StoryStructure;
  plotBeats: StoryPlotBeat[];
  emotionalArc: Array<{
    stage: string;
    emotion: string;
    tensionLevel: number;
    driver: string;
  }>;
  visualDirection: StoryVisualDirection;
  issueOutline: Array<{
    issueNumber: number;
    title: string;
    summary: string;
    keyScenes: string[];
  }>;
  editedAfterApproval: number;
}

interface StoryFoundationEditorProps {
  projectId: string;
  initialVersions: StoryVersionRow[];
  initialWorkflow: WorkflowStatusSummary;
  onRefresh: () => Promise<void>;
}

const REGEN_SECTIONS = [
  { value: "all", label: "Entire Story Foundation" },
  { value: "logline", label: "Logline Only" },
  { value: "synopsis", label: "Synopsis Only" },
  { value: "storyWorld", label: "Story World Only" },
  { value: "centralConflict", label: "Central Conflict Only" },
  { value: "storyStructure", label: "4-Act Structure Only" },
  { value: "plotBeats", label: "Plot Beats Only" },
  { value: "emotionalArc", label: "Emotional Arc Only" },
  { value: "visualDirection", label: "Visual Direction Only" },
  { value: "issueOutline", label: "Issue Outline Only" },
];

export function StoryFoundationEditor({
  projectId,
  initialVersions,
  initialWorkflow,
  onRefresh,
}: StoryFoundationEditorProps) {
  const router = useRouter();
  const locale = useLocale();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const textGuard = useModelGuard("text");

  const defaultSelected =
    initialVersions.find((v) => v.status === "approved") ?? initialVersions[0] ?? null;
  const [selectedId, setSelectedId] = useState<string>(defaultSelected?.id || "");
  const activeVersion =
    initialVersions.find((v) => v.id === selectedId) ?? initialVersions[0] ?? null;

  const [title, setTitle] = useState(activeVersion?.title || "");
  const [logline, setLogline] = useState(activeVersion?.logline || "");
  const [premise, setPremise] = useState(activeVersion?.premise || "");
  const [synopsis, setSynopsis] = useState(activeVersion?.synopsis || "");
  const [storyWorld, setStoryWorld] = useState(activeVersion?.storyWorld || "");
  const [centralConflict, setCentralConflict] = useState(
    activeVersion?.centralConflict || ""
  );
  const [structure, setStructure] = useState<StoryStructure>(
    activeVersion?.storyStructure || {
      beginning: "",
      middle: "",
      climax: "",
      resolution: "",
    }
  );
  const [plotBeats, setPlotBeats] = useState<StoryPlotBeat[]>(
    activeVersion?.plotBeats || []
  );
  const [visualDir, setVisualDir] = useState<StoryVisualDirection>(
    activeVersion?.visualDirection || {
      artStyle: "",
      colorPalette: "",
      cameraLanguage: "",
      atmosphere: "",
      universeContrastNotes: "",
    }
  );

  const [regenSection, setRegenSection] = useState("all");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);

  function loadVersionIntoForm(ver: StoryVersionRow) {
    setSelectedId(ver.id);
    setTitle(ver.title || "");
    setLogline(ver.logline || "");
    setPremise(ver.premise || "");
    setSynopsis(ver.synopsis || "");
    setStoryWorld(ver.storyWorld || "");
    setCentralConflict(ver.centralConflict || "");
    setStructure(
      ver.storyStructure || { beginning: "", middle: "", climax: "", resolution: "" }
    );
    setPlotBeats(ver.plotBeats || []);
    setVisualDir(
      ver.visualDirection || {
        artStyle: "",
        colorPalette: "",
        cameraLanguage: "",
        atmosphere: "",
        universeContrastNotes: "",
      }
    );
  }

  async function handleGenerate(sectionOverride?: string) {
    if (!textGuard()) return;
    setGenerating(true);
    try {
      const targetSection = sectionOverride || regenSection;
      const res = await apiFetch(`/api/projects/${projectId}/theory/story`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelConfig: getModelConfig(),
          section: targetSection,
          baseVersionId: activeVersion?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate story");
      toast.success("New story version created");
      await onRefresh();
      if (data.story) loadVersionIntoForm(data.story);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Story generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveEdits() {
    if (!activeVersion) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/theory/story`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId: activeVersion.id,
          title,
          logline,
          premise,
          synopsis,
          storyWorld,
          centralConflict,
          storyStructure: structure,
          plotBeats,
          visualDirection: visualDir,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save story");
      toast.success("Story Foundation saved");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save edits");
    } finally {
      setSaving(false);
    }
  }

  async function handleRestoreVersion(verId: string) {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/theory/story`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restoreVersionId: verId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to restore story version");
      toast.success("Restored version as editable draft");
      await onRefresh();
      if (data.story) loadVersionIntoForm(data.story);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restore failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveAndContinue() {
    if (!activeVersion) return;
    setApproving(true);
    try {
      // Persist any unsaved section edits first cleanly
      const saveRes = await apiFetch(`/api/projects/${projectId}/theory/story`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId: activeVersion.id,
          title,
          logline,
          premise,
          synopsis,
          storyWorld,
          centralConflict,
          storyStructure: structure,
          plotBeats,
          visualDirection: visualDir,
        }),
      });
      if (!saveRes.ok) {
        const err = await saveRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save story before approving");
      }

      const approveRes = await apiFetch(
        `/api/projects/${projectId}/theory/story/approve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ versionId: activeVersion.id }),
        }
      );
      const data = await approveRes.json();
      if (!approveRes.ok) throw new Error(data.error || "Approval failed");

      toast.success("Story Foundation approved! Moving to Character Bible.");
      await onRefresh();
      router.push(`/${locale}/project/${projectId}/theory/characters`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setApproving(false);
    }
  }

  if (!activeVersion) {
    return (
      <div className="rounded-2xl border border-dashed border-[--border-subtle] bg-white p-12 text-center space-y-4">
        <BookOpen className="mx-auto h-10 w-10 text-primary/60" />
        <h3 className="text-base font-bold text-[--text-primary]">
          No Story Foundation Generated Yet
        </h3>
        <p className="mx-auto max-w-md text-xs text-[--text-muted]">
          {initialWorkflow.hasAnalysis
            ? "Your theory analysis is ready. Generate your Story Foundation to begin reviewing narrative structure, beats, and character motivations."
            : "Please write and analyze your theory first before generating a Story Foundation."}
        </p>
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(`/${locale}/project/${projectId}/theory`)}
          >
            Back to Theory Studio
          </Button>
          {initialWorkflow.hasAnalysis && (
            <Button
              size="sm"
              onClick={() => void handleGenerate("all")}
              disabled={generating}
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : null}
              Generate Story Foundation
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header & Version Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xl font-bold text-[--text-primary]">
              Story Foundation Review
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                activeVersion.status === "approved"
                  ? "bg-emerald-100 text-emerald-700"
                  : activeVersion.status === "superseded"
                    ? "bg-slate-100 text-slate-600"
                    : "bg-amber-100 text-amber-800"
              }`}
            >
              {activeVersion.status === "approved"
                ? "Approved Canon"
                : activeVersion.status === "superseded"
                  ? "Superseded"
                  : "AI Draft"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[--text-muted]">
            Edit sections directly, regenerate individual parts, restore earlier versions, or approve to unlock Character Intelligence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeVersion.id}
            onChange={(e) => {
              const found = initialVersions.find((v) => v.id === e.target.value);
              if (found) loadVersionIntoForm(found);
            }}
            className="h-8 rounded-md border border-input bg-white px-2.5 text-xs"
          >
            {initialVersions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNum} — {v.label} ({v.status})
              </option>
            ))}
          </select>

          {activeVersion.status !== "draft" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleRestoreVersion(activeVersion.id)}
              disabled={saving}
              className="gap-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clone as Draft
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveEdits}
            disabled={saving}
            className="gap-1.5"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Edits
          </Button>

          <Button
            size="sm"
            onClick={handleApproveAndContinue}
            disabled={approving}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {approving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            Approve Story & Continue
          </Button>
        </div>
      </div>

      {activeVersion.editedAfterApproval === 1 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          <span>
            This approved story was edited afterwards. Existing characters have been flagged as potentially stale without deleting visual assets — re-approve this story and review characters if needed.
          </span>
        </div>
      )}

      {/* Selective Regeneration Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[--border-subtle] bg-white px-4 py-3">
        <span className="text-xs font-medium text-[--text-secondary]">
          Selective Regeneration (preserves unrelated approved/edited sections):
        </span>
        <div className="flex items-center gap-2">
          <select
            value={regenSection}
            onChange={(e) => setRegenSection(e.target.value)}
            className="h-8 rounded-md border border-input bg-white px-2.5 text-xs"
          >
            {REGEN_SECTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleGenerate()}
            disabled={generating}
            className="gap-1.5"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Regenerate
          </Button>
        </div>
      </div>

      {/* Core Editable Narrative Sections */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-4">
          <div className="space-y-1.5">
            <Label>Story Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Logline</Label>
            <Textarea
              rows={2}
              value={logline}
              onChange={(e) => setLogline(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Premise</Label>
            <Textarea
              rows={3}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Central Conflict</Label>
            <Textarea
              rows={3}
              value={centralConflict}
              onChange={(e) => setCentralConflict(e.target.value)}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-4">
          <div className="space-y-1.5">
            <Label>Complete Synopsis</Label>
            <Textarea
              rows={6}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Story World & Universe Rules</Label>
            <Textarea
              rows={5}
              value={storyWorld}
              onChange={(e) => setStoryWorld(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* 4-Act Story Structure */}
      <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-3">
        <h3 className="text-sm font-bold text-[--text-primary]">
          Story Structure (Beginning → Middle → Climax → Resolution)
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {(["beginning", "middle", "climax", "resolution"] as const).map((act) => (
            <div key={act} className="space-y-1.5">
              <Label className="capitalize">{act}</Label>
              <Textarea
                rows={3}
                value={structure[act] || ""}
                onChange={(e) =>
                  setStructure((s) => ({ ...s, [act]: e.target.value }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* Plot Beats */}
      <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[--text-primary]">
            Major Plot Beats ({plotBeats.length})
          </h3>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setPlotBeats((prev) => [
                ...prev,
                {
                  order: prev.length + 1,
                  title: `Beat ${prev.length + 1}`,
                  summary: "",
                  stakes: "",
                  source: "user_stated",
                },
              ])
            }
            className="gap-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Beat
          </Button>
        </div>

        <div className="space-y-3">
          {plotBeats.map((beat, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[--border-subtle] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <Input
                  value={beat.title}
                  onChange={(e) =>
                    setPlotBeats((prev) =>
                      prev.map((b, i) =>
                        i === idx ? { ...b, title: e.target.value } : b
                      )
                    )
                  }
                  className="h-8 text-xs font-semibold"
                />
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] whitespace-nowrap">
                  {beat.source === "user_stated" ? "User Canon" : "AI Draft"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPlotBeats((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="text-[--text-muted] hover:text-red-500 p-1"
                  aria-label="Remove beat"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <Textarea
                rows={2}
                value={beat.summary}
                onChange={(e) =>
                  setPlotBeats((prev) =>
                    prev.map((b, i) =>
                      i === idx ? { ...b, summary: e.target.value } : b
                    )
                  )
                }
                placeholder="What happens in this beat?"
                className="text-xs"
              />
              <Input
                value={beat.stakes}
                onChange={(e) =>
                  setPlotBeats((prev) =>
                    prev.map((b, i) =>
                      i === idx ? { ...b, stakes: e.target.value } : b
                    )
                  )
                }
                placeholder="Emotional or physical stakes..."
                className="h-8 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Visual Direction & Character Motivations */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-[--text-primary]">Visual Direction</h3>
          <div className="space-y-2 text-xs">
            <div>
              <Label>Art Style</Label>
              <Input
                value={visualDir.artStyle || ""}
                onChange={(e) =>
                  setVisualDir((v) => ({ ...v, artStyle: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Color Palette</Label>
              <Input
                value={visualDir.colorPalette || ""}
                onChange={(e) =>
                  setVisualDir((v) => ({ ...v, colorPalette: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Universe Contrast Notes</Label>
              <Textarea
                rows={2}
                value={visualDir.universeContrastNotes || ""}
                onChange={(e) =>
                  setVisualDir((v) => ({
                    ...v,
                    universeContrastNotes: e.target.value,
                  }))
                }
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[--border-subtle] bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-[--text-primary]">
            Emotional Arc & Issue Outline
          </h3>
          <div className="space-y-2 text-xs max-h-56 overflow-y-auto pr-1">
            {activeVersion.emotionalArc.map((ea, i) => (
              <div
                key={i}
                className="rounded-lg bg-[--surface] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-[--text-primary]">
                    {ea.stage}:
                  </span>{" "}
                  <span>{ea.emotion}</span>
                  {ea.driver && (
                    <span className="text-[--text-muted]"> — {ea.driver}</span>
                  )}
                </div>
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  Tension {ea.tensionLevel}/10
                </span>
              </div>
            ))}
            {activeVersion.issueOutline.map((iss, i) => (
              <div key={`iss-${i}`} className="rounded-lg border border-[--border-subtle] p-2.5">
                <p className="font-semibold text-[--text-primary]">
                  Issue #{iss.issueNumber}: {iss.title}
                </p>
                <p className="text-[--text-secondary] mt-0.5">{iss.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

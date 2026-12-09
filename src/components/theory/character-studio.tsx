"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import { useModelStore } from "@/stores/model-store";
import { useModelGuard } from "@/hooks/use-model-guard";
import { getImageModelCapabilities } from "@/lib/ai/model-limits";
import { CHARACTER_SHEET_VIEWS } from "@/lib/theory/constants";
import {
  CharacterBibleEditor,
  type StudioCharacterRow,
} from "./character-bible-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Sparkles,
  Users,
  Search,
  Plus,
  CheckCircle2,
  Loader2,
  Upload,
  Grid,
  ZoomIn,
  RefreshCw,
  AlertTriangle,
  Star,
  X,
  ArrowRight,
  Layers,
} from "lucide-react";
import type {
  ReconciliationCandidate,
  WorkflowStatusSummary,
} from "@/lib/theory/types";

const APPROVAL_BADGE: Record<string, string> = {
  not_started: "bg-slate-100 text-slate-600",
  draft: "bg-slate-100 text-slate-700",
  generating: "bg-blue-100 text-blue-700",
  ready_for_review: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-700",
  revision_needed: "bg-orange-100 text-orange-700",
  failed: "bg-red-100 text-red-700",
};

interface CharacterStudioProps {
  projectId: string;
  initialCharacters: StudioCharacterRow[];
  initialWorkflow: WorkflowStatusSummary;
  onRefresh: () => Promise<void>;
}

export function CharacterStudio({
  projectId,
  initialCharacters,
  initialWorkflow,
  onRefresh,
}: CharacterStudioProps) {
  const router = useRouter();
  const locale = useLocale();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const textGuard = useModelGuard("text");
  const imageGuard = useModelGuard("image");

  const [selectedCharId, setSelectedCharId] = useState<string>(
    initialCharacters[0]?.id || ""
  );
  const [search, setSearch] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [generatingView, setGeneratingView] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [bibleDirty, setBibleDirty] = useState(false);
  const [reconcileList, setReconcileList] = useState<ReconciliationCandidate[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUniverse, setNewUniverse] = useState("");
  const [newRole, setNewRole] = useState("supporting_hero");
  const [addingManual, setAddingManual] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedChar =
    initialCharacters.find((c) => c.id === selectedCharId) ??
    initialCharacters[0] ??
    null;

  function selectCharacterSafely(nextId: string) {
    if (nextId === selectedChar?.id) return;
    if (
      bibleDirty &&
      !window.confirm(
        `You have unsaved Character Bible edits for ${selectedChar?.name || "this character"}. Discard unsaved changes and switch?`
      )
    ) {
      return;
    }
    setBibleDirty(false);
    setSheetError(null);
    setSelectedCharId(nextId);
  }

  const filteredChars = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return initialCharacters;
    return initialCharacters.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.universeName || "").toLowerCase().includes(q) ||
        (c.role || "").toLowerCase().includes(q)
    );
  }, [initialCharacters, search]);

  const modelCfg = getModelConfig();
  const imgCaps = getImageModelCapabilities(
    modelCfg.image?.protocol || "gemini",
    modelCfg.image?.modelId || "gemini-3.1-flash-image"
  );

  async function handleExtractCharacters() {
    if (!initialWorkflow.hasApprovedStory) {
      toast.error("Please approve your Story Foundation first.");
      return;
    }
    if (!textGuard()) return;
    setExtracting(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/extract-from-story`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modelConfig: getModelConfig() }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Character extraction failed");
      setReconcileList(data.reconciliationCandidates || []);
      toast.success(
        `Extracted ${data.created?.length ?? 0} new character(s)` +
          (data.skippedDuplicates?.length
            ? `, matched ${data.skippedDuplicates.length} existing`
            : "")
      );
      await onRefresh();
      if (!selectedCharId && data.created?.[0]?.id) {
        setSelectedCharId(data.created[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  }

  async function handleReconcile(
    cand: ReconciliationCandidate,
    action: "merge" | "create_separate" | "skip"
  ) {
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/reconcile`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            existingCharacterId: cand.existingCharacterId,
            linkAsAlternateUniverse: action === "create_separate",
            candidatePayload: cand.candidatePayload,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reconciliation failed");
      setReconcileList((prev) => prev.filter((item) => item !== cand));
      toast.success(`Character reconciled (${action.replace(/_/g, " ")})`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reconciliation failed");
    }
  }

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAddingManual(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/characters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          universeName: newUniverse.trim(),
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create character");
      setNewName("");
      setNewUniverse("");
      setShowAddForm(false);
      await onRefresh();
      setSelectedCharId(data.id);
      toast.success("Character created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Creation failed");
    } finally {
      setAddingManual(false);
    }
  }

  async function handleGenerateSheetAsset(
    action: "generate_view" | "generate_turnaround_pack" | "compose_sheet",
    viewType?: string
  ) {
    if (!selectedChar) return;
    if (action !== "compose_sheet" && !imageGuard()) return;
    setGeneratingView(viewType || action);
    setSheetError(null);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${selectedChar.id}/assets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            viewType,
            modelConfig: getModelConfig(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sheet generation failed");
      toast.success(
        action === "compose_sheet"
          ? "Composite multi-view sheet assembled"
          : "Character sheet view generated"
      );
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sheet generation failed";
      setSheetError(msg);
      toast.error(msg, { duration: 7000 });
    } finally {
      setGeneratingView(null);
    }
  }

  async function handleUploadManualRef(file: File) {
    if (!selectedChar) return;
    const form = new FormData();
    form.append("file", file);
    setGeneratingView("upload");
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${selectedChar.id}/upload`,
        {
          method: "POST",
          body: form,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      toast.success("Reference image uploaded");
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setGeneratingView(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleActivateAsset(assetId: string, setAsMaster: boolean) {
    if (!selectedChar) return;
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${selectedChar.id}/assets/${assetId}/activate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ setAsMaster }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Activation failed");
      toast.success(
        setAsMaster
          ? "Set as active Master Reference"
          : "Restored selected version"
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Activation failed");
    }
  }

  async function handleApproveCharacter(assetId: string) {
    if (!selectedChar) return;
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${selectedChar.id}/approve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assetId }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");
      toast.success(`${selectedChar.name} master reference approved!`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    }
  }

  const allViewTypes = [
    ...CHARACTER_SHEET_VIEWS.map((v) => ({
      viewType: v.viewType,
      label: v.label,
      generatable: true,
    })),
    { viewType: "composite_sheet", label: "Composite Sheet", generatable: false },
    { viewType: "manual_upload", label: "Manual Uploads", generatable: false },
  ];

  const masterAsset =
    selectedChar?.assets.find(
      (a) => a.id === selectedChar.approvedAssetId
    ) ??
    selectedChar?.assets.find((a) => a.isMaster === 1 && a.isActive === 1) ??
    selectedChar?.assets.find((a) => a.isActive === 1 && a.fileUrl) ??
    null;

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Ready for Comic Planning Final Milestone */}
      {initialWorkflow.readyForComicPlanning && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-emerald-900">
                Ready for Comic Planning — Approved Narrative & Visual Foundation Complete
              </h3>
              <p className="text-xs text-emerald-800">
                Story Foundation and all {initialWorkflow.approvedCharacterCount} character master references are approved and preserved cleanly for comic page generation (Phase 6D).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
              Ready for Comic Planning
            </span>
            <Link
              href={`/${locale}/project/${projectId}/storybook`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Layers className="h-3.5 w-3.5" />
              Editorial Storybook
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href={`/${locale}/project/${projectId}/comics`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Comic Grid Studio
            </Link>
          </div>
        </div>
      )}

      {/* Story Approval Gate Warning */}
      {!initialWorkflow.hasApprovedStory && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-xs text-amber-900">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">Story Approval Gate Active</p>
              <p>
                Approve your Story Foundation before extracting characters with AI. You can still add manual characters if needed.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              router.push(`/${locale}/project/${projectId}/theory/story`)
            }
          >
            Review & Approve Story
          </Button>
        </div>
      )}

      {/* Header Actions */}
      <div className="bento-card p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[--text-primary]">
            Character Bible &amp; Reference Studio
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[--text-secondary]">
            Edit character identities cleanly, generate multi-view references, and lock each character&apos;s Master Reference.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAddForm((v) => !v)}
            className="gap-1.5 rounded-xl"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Character
          </Button>
          <Button
            size="sm"
            onClick={handleExtractCharacters}
            disabled={!initialWorkflow.hasApprovedStory || extracting}
            className="gap-1.5 rounded-xl"
          >
            {extracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {extracting ? "Extracting..." : "Extract Characters"}
          </Button>
        </div>
      </div>

      {/* Add Manual Character Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateManual}
          className="grid gap-3 rounded-2xl border border-[--border-subtle] bg-white p-4 md:grid-cols-4 items-end"
        >
          <div>
            <label className="text-xs font-medium">Name *</label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Peter Parker"
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium">Universe</label>
            <Input
              value={newUniverse}
              onChange={(e) => setNewUniverse(e.target.value)}
              placeholder="e.g., Universe X"
            />
          </div>
          <div>
            <label className="text-xs font-medium">Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="main_hero">Main Hero</option>
              <option value="main_villain">Main Villain</option>
              <option value="supporting_hero">Supporting Hero</option>
              <option value="supporting_villain">Supporting Villain</option>
              <option value="neutral">Neutral</option>
              <option value="background">Background</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={addingManual}>
              {addingManual ? "Adding..." : "Create"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowAddForm(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* Duplicate Reconciliation Queue */}
      {reconcileList.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 space-y-3">
          <h3 className="text-xs font-bold text-amber-900">
            Reconcile Potential Duplicate / Alternate-Universe Characters ({reconcileList.length})
          </h3>
          {reconcileList.map((cand, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 border border-amber-200 text-xs"
            >
              <div>
                <p className="font-semibold text-[--text-primary]">
                  {cand.extractedName} ({cand.extractedUniverse || "Primary"}) ↔{" "}
                  {cand.existingCharacterName} ({cand.existingUniverse || "Primary"})
                </p>
                <p className="text-[--text-muted]">{cand.reason}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleReconcile(cand, "merge")}
                >
                  Merge Existing
                </Button>
                <Button
                  size="sm"
                  onClick={() => void handleReconcile(cand, "create_separate")}
                >
                  Keep Separate (Link AU)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleReconcile(cand, "skip")}
                >
                  Skip
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Responsive Split Studio: Mobile Horizontal Pills + Sticky Desktop List */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,300px)_minmax(0,1fr)]">
        {/* Searchable Character Selector (Sticky on xl desktop, compact switcher on smaller viewports) */}
        <aside className="bento-card space-y-3 p-3.5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[--text-muted]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search characters..."
              className="pl-8 text-xs rounded-xl bg-[#F7F8FA]"
            />
          </div>

          {filteredChars.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[--border-subtle] p-5 text-center text-xs text-[--text-muted]">
              <Users className="mx-auto h-6 w-6 mb-2 opacity-60" />
              No characters yet. Extract from approved story or add manually.
            </div>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {filteredChars.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => selectCharacterSafely(ch.id)}
                  className={`flex min-w-[240px] shrink-0 items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all lg:min-w-0 lg:w-full ${
                    selectedChar?.id === ch.id
                      ? "border-primary bg-primary/[0.06] ring-1 ring-primary"
                      : "border-[--border-subtle] bg-white hover:border-[--border-hover] hover:bg-[#F7F8FA]"
                  }`}
                >
                  <div className="h-11 w-11 flex-shrink-0 overflow-hidden rounded-lg bg-[#F2F4F7] border border-[--border-subtle] flex items-center justify-center">
                    {ch.referenceImage ? (
                      <Image
                        src={uploadUrl(ch.referenceImage)}
                        alt={ch.name}
                        width={44}
                        height={44}
                        loading="lazy"
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Users className="h-4 w-4 text-[--text-muted]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[--text-primary]">
                      {ch.name}
                    </p>
                    <p className="truncate text-[11px] text-[--text-secondary]">
                      {(ch.role || "character").replace(/_/g, " ")}
                      {ch.universeName ? ` · ${ch.universeName}` : ""}
                    </p>
                    <div className="mt-1 flex items-center gap-1">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          APPROVAL_BADGE[ch.approvalStatus] ||
                          APPROVAL_BADGE.draft
                        }`}
                      >
                        {ch.approvalStatus.replace(/_/g, " ")}
                      </span>
                      {ch.isStale === 1 && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          stale
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Selected Character Details & Sheet Studio */}
        {selectedChar ? (
          <div className="min-w-0 space-y-6">
            {/* Character Bible Editor */}
            <CharacterBibleEditor
              key={`${selectedChar.id}-${selectedChar.bibleVersion}`}
              projectId={projectId}
              character={selectedChar}
              onSaved={onRefresh}
              onDirtyChange={setBibleDirty}
            />

            {/* Character Sheet Studio + Approval Panel */}
            <div className="space-y-4 rounded-2xl border border-[--border-subtle] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[--border-subtle] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[--text-primary]">
                    Character Sheet Studio & Master Approval — {selectedChar.name}
                  </h3>
                  <p className="text-[11px] text-[--text-muted]">
                    {imgCaps.supportsReferenceConditioning
                      ? `Active image model supports reference conditioning (up to ${imgCaps.maxReferenceImages} refs). Master portrait conditions downstream views.`
                      : `Note: ${imgCaps.note} Prompts still carry full Character Bible canon & composite assembly works across individual views.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadManualRef(f);
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={generatingView !== null}
                    className="gap-1.5"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Ref
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleGenerateSheetAsset("compose_sheet")}
                    disabled={
                      generatingView !== null ||
                      selectedChar.assets.filter(
                        (a) => a.viewType !== "composite_sheet" && a.isActive === 1 && a.fileUrl
                      ).length < 2
                    }
                    title="Upload or generate at least 2 character views to assemble a composite grid"
                    className="gap-1.5"
                  >
                    <Grid className="h-3.5 w-3.5" />
                    Compose Sheet
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      void handleGenerateSheetAsset("generate_turnaround_pack")
                    }
                    disabled={generatingView !== null}
                    className="gap-1.5"
                  >
                    {generatingView === "generate_turnaround_pack" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Generate Turnaround Pack
                  </Button>
                </div>
              </div>

              {/* Active Master Approval Box */}
              {sheetError && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-semibold">{sheetError}</p>
                      <p className="mt-0.5 text-[11px] text-amber-800">
                        You can upload an image directly via <strong>Upload Ref</strong> or enable Gemini/OpenAI image quota in your provider dashboard.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 border-amber-400 bg-white text-xs text-amber-950 hover:bg-amber-100"
                  >
                    <Upload className="mr-1 h-3 w-3" /> Upload Ref Instead
                  </Button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[--border-subtle] bg-[--surface]/60 p-4">
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 overflow-hidden rounded-xl border border-[--border-subtle] bg-white flex items-center justify-center">
                    {masterAsset?.fileUrl ? (
                      <Image
                        src={uploadUrl(masterAsset.fileUrl)}
                        alt={`${selectedChar.name} master`}
                        width={80}
                        height={80}
                        loading="lazy"
                        unoptimized
                        className="h-full w-full object-cover cursor-pointer"
                        onClick={() =>
                          setLightboxSrc(uploadUrl(masterAsset.fileUrl!))
                        }
                      />
                    ) : (
                      <Users className="h-7 w-7 text-[--text-muted]" />
                    )}
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-[--text-primary]">
                      Canonical Master Reference
                    </p>
                    <p className="text-[--text-muted]">
                      {masterAsset
                        ? `${masterAsset.viewType.replace(/_/g, " ")} (v${masterAsset.assetVersion}) • ${masterAsset.sourceType}`
                        : "No reference selected yet. Generate or upload a view below."}
                    </p>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        APPROVAL_BADGE[selectedChar.approvalStatus] ||
                        APPROVAL_BADGE.draft
                      }`}
                    >
                      Status: {selectedChar.approvalStatus.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {masterAsset?.fileUrl && (
                    <Button
                      size="sm"
                      onClick={() => void handleApproveCharacter(masterAsset.id)}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {selectedChar.approvedAssetId === masterAsset.id &&
                      selectedChar.approvalStatus === "approved"
                        ? "Approved Master"
                        : "Approve Master Reference"}
                    </Button>
                  )}
                </div>
              </div>

              {/* Views Grid + Per-view Version History */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {allViewTypes.map((vt) => {
                  const history = selectedChar.assets.filter(
                    (a) => a.viewType === vt.viewType
                  );
                  const current =
                    history.find((a) => a.isActive === 1) ?? history[0] ?? null;

                  return (
                    <div
                      key={vt.viewType}
                      className="rounded-xl border border-[--border-subtle] p-3 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[--text-primary]">
                          {vt.label}
                        </span>
                        {history.length > 0 && (
                          <select
                            aria-label={`${vt.label} version`}
                            value={current?.id || ""}
                            onChange={(e) =>
                              void handleActivateAsset(e.target.value, false)
                            }
                            className="h-6 rounded border border-input bg-white px-1.5 text-[10px]"
                          >
                            {history.map((h) => (
                              <option key={h.id} value={h.id}>
                                v{h.assetVersion}
                                {h.isActive === 1 ? " (active)" : ""}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="relative h-44 w-full overflow-hidden rounded-lg bg-[--surface] border border-[--border-subtle] flex items-center justify-center">
                        {current?.fileUrl ? (
                          <>
                            <Image
                              src={uploadUrl(current.fileUrl)}
                              alt={`${selectedChar.name} ${vt.label}`}
                              width={640}
                              height={440}
                              loading="lazy"
                              unoptimized
                              className="h-full w-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxSrc(uploadUrl(current.fileUrl!))
                              }
                              className="absolute bottom-2 right-2 rounded-lg bg-black/60 p-1.5 text-white hover:bg-black/80"
                              title="Zoom view"
                            >
                              <ZoomIn className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-[--text-muted]">
                            Not generated yet
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        {vt.generatable && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              void handleGenerateSheetAsset(
                                "generate_view",
                                vt.viewType
                              )
                            }
                            disabled={generatingView !== null}
                            className="h-7 px-2 text-[11px] gap-1"
                          >
                            {generatingView === vt.viewType ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            {current ? "Regenerate" : "Generate"}
                          </Button>
                        )}
                        {current?.fileUrl && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              void handleActivateAsset(current.id, true)
                            }
                            className="h-7 px-2 text-[11px] gap-1 text-amber-700 hover:text-amber-900"
                          >
                            <Star className="h-3 w-3" />
                            Set Master
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Lightbox Zoom Modal */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            className="absolute top-5 right-5 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setLightboxSrc(null)}
          >
            <X className="h-5 w-5" />
          </button>
          <Image
            src={lightboxSrc}
            alt="Character sheet preview"
            width={1200}
            height={1200}
            unoptimized
            className="max-h-[90vh] max-w-[90vw] rounded-xl object-contain bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

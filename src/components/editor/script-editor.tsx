"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useProjectStore } from "@/stores/project-store";
import { useModelStore } from "@/stores/model-store";
import { useTranslations } from "next-intl";
import { Sparkles, Loader2, FileText, Lightbulb, ListOrdered, Save, Check, AlertCircle } from "lucide-react";
import { InlineModelPicker } from "@/components/editor/model-selector";
import { AgentPicker } from "@/components/agent-picker";
import { apiFetch } from "@/lib/api-fetch";
import { useModelGuard } from "@/hooks/use-model-guard";
import { PromptEditButton } from "@/components/prompt-templates/prompt-edit-button";
import { toast } from "sonner";

export function ScriptEditor() {
  const t = useTranslations();
  const { project, currentEpisodeId, updateIdea, updateOutline, updateScript, fetchProject } = useProjectStore();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [generating, setGenerating] = useState(false);
  const [generatingOutline, setGeneratingOutline] = useState(false);
  const [outline, setOutline] = useState(project?.outline || "");
  const textGuard = useModelGuard("text");
  const scriptTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Sync outline and reset save status when project or active episode changes
  useEffect(() => {
    setOutline(project?.outline || "");
  }, [project?.id, currentEpisodeId, project?.outline]);

  useEffect(() => {
    setSaveStatus("idle");
  }, [project?.id, currentEpisodeId]);

  useEffect(() => {
    if (generating && scriptTextareaRef.current) {
      const el = scriptTextareaRef.current;
      el.scrollTop = el.scrollHeight;
    }
  }, [project?.script, generating]);

  // Auto-save: debounced (1.5s after last keystroke) + onBlur + explicit Save button
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const dirtyRef = useRef(false);
  const pendingResaveRef = useRef(false);
  const pendingPayloadRef = useRef<{
    projectId: string;
    episodeId: string | null;
    idea: string;
    script: string;
    outline: string;
  } | null>(null);

  const persistPayload = useCallback(async (snapshot?: {
    projectId: string;
    episodeId: string | null;
    idea: string;
    script: string;
    outline: string;
  }) => {
    const state = useProjectStore.getState();
    const proj = state.project;
    const target = snapshot ?? pendingPayloadRef.current ?? (proj ? {
      projectId: proj.id,
      episodeId: state.currentEpisodeId,
      idea: proj.idea ?? "",
      script: proj.script ?? "",
      outline: proj.outline ?? "",
    } : null);

    if (!target) return;
    pendingPayloadRef.current = null;

    if (savingRef.current) {
      pendingResaveRef.current = true;
      pendingPayloadRef.current = target;
      return;
    }

    savingRef.current = true;
    dirtyRef.current = false;
    setSaving(true);
    setSaveStatus("saving");

    const url = target.episodeId
      ? `/api/projects/${target.projectId}/episodes/${target.episodeId}`
      : `/api/projects/${target.projectId}`;

    try {
      await apiFetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: target.idea,
          script: target.script,
          outline: target.outline,
        }),
      });
      const latest = useProjectStore.getState();
      if (latest.project?.id === target.projectId && latest.currentEpisodeId === target.episodeId) {
        setSaveStatus("saved");
      }
    } catch (err) {
      console.error("Save script error:", err);
      dirtyRef.current = true;
      setSaveStatus("error");
      toast.error(err instanceof Error ? err.message : t("common.saveFailed"));
    } finally {
      savingRef.current = false;
      setSaving(false);
      if (pendingResaveRef.current) {
        pendingResaveRef.current = false;
        void persistPayload();
      }
    }
  }, [t]);

  const scheduleSave = useCallback(() => {
    const state = useProjectStore.getState();
    const proj = state.project;
    if (proj) {
      pendingPayloadRef.current = {
        projectId: proj.id,
        episodeId: state.currentEpisodeId,
        idea: proj.idea ?? "",
        script: proj.script ?? "",
        outline: proj.outline ?? "",
      };
    }
    dirtyRef.current = true;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void persistPayload();
    }, 1500);
  }, [persistPayload]);

  // Warn if navigating/reloading with unsaved pending changes, and flush on unmount
  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (dirtyRef.current || debounceRef.current) {
        e.preventDefault();
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
        void persistPayload();
      }
    };
  }, [persistPayload]);

  if (!project) return null;

  function handleSave(showSuccessToast = false) {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    void persistPayload().then(() => {
      if (showSuccessToast && !dirtyRef.current) {
        toast.success(t("common.saved"));
      }
    });
  }

  async function handleGenerateOutline() {
    if (!project) return;
    if (!textGuard()) return;
    setGeneratingOutline(true);
    setOutline("");

    try {
      const currentEpisodeId = useProjectStore.getState().currentEpisodeId;
      const resp = await apiFetch(`/api/projects/${project.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "script_outline",
          payload: { idea: project.idea || "" },
          modelConfig: getModelConfig(),
          episodeId: currentEpisodeId,
        }),
      });
      if (!resp.ok) throw new Error("Failed to generate outline");

      // Stream response
      if (resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let fullText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          fullText += decoder.decode(value, { stream: true });
          setOutline(fullText);
        }

        // Update store so it persists
        useProjectStore.setState((state) => ({
          project: state.project ? { ...state.project, outline: fullText } : null,
        }));
      }

      await fetchProject(project.id, currentEpisodeId ?? undefined);
    } catch (err) {
      console.error("Outline generate error:", err);
      toast.error(t("common.generationFailed"));
    } finally {
      setGeneratingOutline(false);
    }
  }

  function handleOutlineChange(value: string) {
    setOutline(value);
    updateOutline(value);
    scheduleSave();
  }

  async function handleGenerateScript() {
    if (!project) return;
    if (!textGuard()) return;
    setGenerating(true);

    const idea = project.idea || "";
    const currentEpisodeId = useProjectStore.getState().currentEpisodeId;
    let currentOutline = outline;

    try {
      // Step 1: Auto-generate outline if empty (streaming)
      if (!currentOutline.trim()) {
        setGeneratingOutline(true);
        toast.info(t("project.generatingOutlineFirst") || "Generating outline first...");

        const outlineResp = await apiFetch(`/api/projects/${project.id}/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "script_outline",
            payload: { idea },
            modelConfig: getModelConfig(),
            episodeId: currentEpisodeId,
          }),
        });

        if (outlineResp.ok && outlineResp.body) {
          const reader = outlineResp.body.getReader();
          const decoder = new TextDecoder();
          let fullOutline = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            fullOutline += decoder.decode(value, { stream: true });
            setOutline(fullOutline);
          }

          currentOutline = fullOutline;
          useProjectStore.setState((state) => ({
            project: state.project ? { ...state.project, outline: fullOutline } : null,
          }));
        }
        setGeneratingOutline(false);
      }

      // Step 2: Generate script (with outline if available)
      updateScript("");

      const response = await apiFetch(`/api/projects/${project.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "script_generate",
          payload: { idea, outline: currentOutline || undefined },
          modelConfig: getModelConfig(),
          episodeId: currentEpisodeId,
        }),
      });

      if (response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          fullText += decoder.decode(value, { stream: true });
          updateScript(fullText);
        }
      }

      await fetchProject(project.id, currentEpisodeId ?? undefined);
    } catch (err) {
      console.error("Script generate error:", err);
      toast.error(t("common.generationFailed"));
    }

    setGeneratingOutline(false);
    setGenerating(false);
  }

  return (
    <div className="animate-page-in space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/8">
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <h2 className="font-display text-xl font-bold tracking-tight text-[--text-primary]">
            {t("project.script")}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <PromptEditButton promptKeys={["script_outline", "script_generate"]} projectId={project.id} />
          <InlineModelPicker capability="text" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleSave(true)}
            disabled={saving || generating}
            className="gap-1.5"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : saveStatus === "saved" ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : saveStatus === "error" ? (
              <AlertCircle className="h-3.5 w-3.5 text-red-500" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {saving
                ? t("common.saving")
                : saveStatus === "saved"
                  ? t("common.saved")
                  : t("common.save")}
            </span>
          </Button>
        </div>
      </div>

      {/* Idea input */}
      <div className="rounded-2xl border border-[--border-subtle] bg-white p-1.5">
        <div className="flex items-center gap-2 px-5 pt-3 pb-1">
          <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[--text-muted]">
            {t("project.idea")}
          </span>
        </div>
        <Textarea
          value={project.idea}
          onChange={(e) => { updateIdea(e.target.value); scheduleSave(); }}
          onBlur={() => handleSave()}
          placeholder={t("project.scriptIdeaPlaceholder")}
          rows={4}
          disabled={generating}
          className={`h-[30vh] resize-none overflow-y-auto rounded-xl border-0 bg-transparent px-5 pb-4 font-mono text-sm leading-relaxed placeholder:text-[--text-muted] focus-visible:ring-0 ${
            generating ? "opacity-40" : ""
          }`}
        />
      </div>

      {/* Outline + Generated script — side by side, fixed height */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Outline section */}
        <div className="flex flex-col rounded-2xl border border-[--border-subtle] bg-white p-1.5">
          <div className="flex items-center justify-between px-5 pt-3 pb-1">
            <div className="flex items-center gap-2">
              <ListOrdered className="h-3.5 w-3.5 text-violet-500" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[--text-muted]">
                {t("project.outline")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <AgentPicker projectId={project.id} category="script_outline" />
              <Button
                size="sm"
                onClick={handleGenerateOutline}
                disabled={generatingOutline || generating || !project.idea?.trim()}
              >
                {generatingOutline ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {generatingOutline ? t("common.generating") : t("project.generateOutline")}
              </Button>
            </div>
          </div>

          <Textarea
            value={outline}
            onChange={(e) => handleOutlineChange(e.target.value)}
            onBlur={() => handleSave()}
            placeholder={t("project.outlinePlaceholder")}
            disabled={generatingOutline}
            className={`h-[55vh] max-h-[55vh] resize-none overflow-y-auto rounded-xl border-0 bg-transparent px-5 pb-4 font-mono text-sm leading-relaxed placeholder:text-[--text-muted] focus-visible:ring-0 ${
              generatingOutline ? "opacity-40" : ""
            }`}
          />
        </div>

        {/* Generated script */}
        <div className="flex flex-col rounded-2xl border border-[--border-subtle] bg-white p-1.5">
          <div className="flex items-center justify-between px-5 pt-3 pb-1">
            <div className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[--text-muted]">
                {t("project.generatedScript")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <AgentPicker projectId={project.id} category="script_generate" />
              <Button
                size="sm"
                onClick={handleGenerateScript}
                disabled={generating || generatingOutline || !project.idea?.trim()}
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {generating ? t("common.generating") : t("project.generateScript")}
              </Button>
            </div>
          </div>
          <Textarea
            ref={scriptTextareaRef}
            value={project.script || ""}
            onChange={(e) => { updateScript(e.target.value); if (!generating) scheduleSave(); }}
            onBlur={() => { if (!generating) handleSave(); }}
            placeholder={t("project.scriptPlaceholder")}
            disabled={generating}
            className={`h-[55vh] max-h-[55vh] resize-none overflow-y-auto rounded-xl border-0 bg-transparent px-5 pb-4 font-mono text-sm leading-relaxed placeholder:text-[--text-muted] focus-visible:ring-0 ${
              generating ? "opacity-40" : ""
            }`}
          />
        </div>
      </div>
    </div>
  );
}

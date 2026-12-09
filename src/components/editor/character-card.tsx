"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "next-intl";
import { uploadUrl } from "@/lib/utils/upload-url";
import { useModelStore, type ModelRef } from "@/stores/model-store";
import { Sparkles, Loader2, Copy, Check, ArrowUpCircle, Trash2, ChevronLeft, ChevronRight, Upload, Shirt, Unlink, ChevronDown, ChevronUp } from "lucide-react";
import { InlineModelPicker } from "@/components/editor/model-selector";
import { CharacterCostumesDialog } from "@/components/editor/character-costumes-dialog";
import { apiFetch } from "@/lib/api-fetch";
import { useModelGuard } from "@/hooks/use-model-guard";
import { toast } from "sonner";
import { buildCharacterTurnaroundPrompt } from "@/lib/ai/prompts/character-image";

interface CharacterCardProps {
  id: string;
  projectId: string;
  name: string;
  description: string;
  visualHint: string | null;
  referenceImage: string | null;
  referenceImageHistory?: string | null;
  heightCm?: number | null;
  bodyType?: string | null;
  performanceStyle?: string | null;
  onUpdate: () => void;
  batchGenerating?: boolean;
  scope?: string;
  onPromote?: () => void;
  onDelete?: () => void;
  onUnlink?: () => void;
  episodeName?: string;
}

export function CharacterCard({
  id,
  projectId,
  name,
  description,
  visualHint,
  referenceImage,
  referenceImageHistory,
  heightCm,
  bodyType,
  performanceStyle,
  onUpdate,
  batchGenerating,
  scope,
  onPromote,
  onDelete,
  onUnlink,
  episodeName,
}: CharacterCardProps) {
  const t = useTranslations();
  const getModelConfig = useModelStore((s) => s.getModelConfig);
  const providers = useModelStore((s) => s.providers);
  const defaultImageModel = useModelStore((s) => s.defaultImageModel);
  const [imageModelRef, setImageModelRef] = useState<ModelRef | null>(() => defaultImageModel);
  const [editName, setEditName] = useState(name);
  const [editDesc, setEditDesc] = useState(description);
  const [editVisualHint, setEditVisualHint] = useState(visualHint ?? "");
  const [editHeightCm, setEditHeightCm] = useState(heightCm ? String(heightCm) : "");
  const [editBodyType, setEditBodyType] = useState(bodyType || "average");
  const [editPerformanceStyle, setEditPerformanceStyle] = useState(performanceStyle || "");
  const [showDetails, setShowDetails] = useState(false);
  const [costumesOpen, setCostumesOpen] = useState(false);

  // Sync local state when props change (e.g. after re-extraction)
  useEffect(() => { setEditName(name); }, [name]);
  useEffect(() => { setEditDesc(description); }, [description]);
  useEffect(() => { setEditVisualHint(visualHint ?? ""); }, [visualHint]);
  useEffect(() => { setEditHeightCm(heightCm ? String(heightCm) : ""); }, [heightCm]);
  useEffect(() => { setEditBodyType(bodyType || "average"); }, [bodyType]);
  useEffect(() => { setEditPerformanceStyle(performanceStyle || ""); }, [performanceStyle]);
  const [generating, setGenerating] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const imageGuard = useModelGuard("image");
  const isGenerating = generating || (!!batchGenerating && !referenceImage);

  function resolveImageRef(ref: ModelRef | null) {
    if (!ref) return null;
    const provider = providers.find((p) => p.id === ref.providerId);
    if (!provider) return null;
    return {
      protocol: provider.protocol,
      baseUrl: provider.baseUrl,
      apiKey: provider.apiKey,
      secretKey: provider.secretKey,
      modelId: ref.modelId,
    };
  }

  async function handleSave(overrides?: Partial<{
    name: string;
    description: string;
    visualHint: string;
    heightCm: number;
    bodyType: string;
    performanceStyle: string;
  }>) {
    const trimmedName = (overrides?.name ?? editName).trim();
    if (!trimmedName) {
      setEditName(name);
      return;
    }
    try {
      await apiFetch(`/api/projects/${projectId}/characters/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          description: overrides?.description ?? editDesc,
          visualHint: overrides?.visualHint ?? editVisualHint,
          heightCm: overrides?.heightCm ?? (editHeightCm ? Number(editHeightCm) : 0),
          bodyType: overrides?.bodyType ?? (editBodyType.trim() || "average"),
          performanceStyle: overrides?.performanceStyle ?? editPerformanceStyle,
        }),
      });
      onUpdate();
    } catch (err) {
      console.error("Character save error:", err);
      toast.error(err instanceof Error ? err.message : t("common.saveFailed"));
    }
  }

  async function handleGenerateImage() {
    if (!imageGuard()) return;
    setGenerating(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "single_character_image",
          payload: { characterId: id },
          modelConfig: { ...getModelConfig(), image: resolveImageRef(imageModelRef) },
        }),
      });
      await response.json();
    } catch (err) {
      console.error("Character image error:", err);
      toast.error(t("common.generationFailed"));
    }
    setGenerating(false);
    onUpdate();
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Unsupported image format. Please upload PNG, JPG, or WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image file too large (max 10MB)");
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await apiFetch(`/api/projects/${projectId}/characters/${id}/upload`, {
        method: "POST",
        body: form,
      });
      toast.success(t("common.saved"));
      onUpdate();
    } catch (err) {
      console.error("Character image upload error:", err);
      toast.error(err instanceof Error ? err.message : t("common.uploadFailed"));
    }
    setUploading(false);
  }

  return (
    <div className="group overflow-hidden rounded-2xl border border-[--border-subtle] bg-white transition-all duration-300 hover:border-[--border-hover] hover:shadow-lg hover:shadow-black/5">
      {/* Avatar area */}
      <div className="relative flex items-center justify-center bg-gradient-to-b from-[--surface] to-white p-8">
        {(onDelete || onUnlink) && (
          <div className="absolute right-2 top-2 z-10 flex items-center gap-1 opacity-0 transition-all group-hover:opacity-100">
            {onUnlink && (
              <button
                type="button"
                onClick={onUnlink}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/85 text-white transition-colors hover:bg-amber-600"
                title={t("character.unlinkFromEpisode")}
                aria-label={t("character.unlinkFromEpisode")}
              >
                <Unlink className="h-3.5 w-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-red-500/80 text-white transition-colors hover:bg-red-600"
                title={t("common.delete")}
                aria-label={t("common.delete")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
        {referenceImage ? (() => {
          let history: string[] = [];
          try { history = JSON.parse(referenceImageHistory || "[]"); } catch {}
          if (history.length === 0 && referenceImage) history = [referenceImage];
          const currentIdx = Math.max(0, history.indexOf(referenceImage));
          const showArrows = history.length > 1;
          async function switchTo(newPath: string) {
            try {
              await apiFetch(`/api/projects/${projectId}/characters/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ referenceImage: newPath }),
              });
              onUpdate();
            } catch (err) {
              toast.error(err instanceof Error ? err.message : t("common.saveFailed"));
            }
          }
          return (
            <div className="relative w-full aspect-video overflow-hidden rounded-xl cursor-pointer group" onClick={() => setLightbox(true)}>
              <img
                src={uploadUrl(referenceImage)}
                alt={name}
                className="w-full h-full object-cover"
              />
              <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                {t("character.masterReference")}
              </span>
              {showArrows && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = (currentIdx - 1 + history.length) % history.length;
                      switchTo(history[next]);
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = (currentIdx + 1) % history.length;
                      switchTo(history[next]);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/70"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-black/60 px-2 py-0.5 text-[10px] text-white">
                    {currentIdx + 1}/{history.length}
                  </span>
                </>
              )}
            </div>
          );
        })() : isGenerating ? (
          <div className="w-full aspect-video rounded-xl animate-shimmer" />
        ) : (
          <div className="flex w-full aspect-video items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-accent/10 text-3xl font-bold text-primary">
            {name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      {/* Scope badge */}
      {scope && (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              scope === "main"
                ? "bg-blue-100 text-blue-700"
                : "bg-purple-100 text-purple-700"
            }`}
          >
            {scope === "main" ? t("episode.mainCharacter") : t("episode.guestCharacter")}
          </span>
          {episodeName && (
            <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
              {episodeName}
            </span>
          )}
          {scope === "guest" && onPromote && (
            <button
              onClick={onPromote}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 transition-colors"
            >
              <ArrowUpCircle className="h-3 w-3" />
              {t("episode.promoteToMain")}
            </button>
          )}
        </div>
      )}

      {/* Info */}
      <div className="space-y-3 p-4">
        <Input
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          onBlur={() => void handleSave()}
          className="h-9 font-display font-semibold text-base"
        />
        <Textarea
          value={editDesc}
          onChange={(e) => setEditDesc(e.target.value)}
          onBlur={() => void handleSave()}
          placeholder={t("character.description")}
          className="h-32 resize-none text-sm"
        />
        <Input
          value={editVisualHint}
          onChange={(e) => setEditVisualHint(e.target.value)}
          onBlur={() => void handleSave()}
          placeholder={t("character.visualHint")}
          className="h-8 text-xs text-muted-foreground"
        />

        {/* Appearance details & Costumes toolbar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[--text-muted] hover:text-[--text-primary]"
          >
            {showDetails ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {t("character.details")}
          </button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs text-[--text-secondary]"
            onClick={() => setCostumesOpen(true)}
          >
            <Shirt className="h-3.5 w-3.5" />
            {t("character.costumes")}
          </Button>
        </div>

        {showDetails && (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[--border-subtle] bg-[--surface]/40 p-2.5">
            <Input
              type="number"
              min={0}
              value={editHeightCm}
              onChange={(e) => setEditHeightCm(e.target.value)}
              onBlur={() => void handleSave()}
              placeholder={t("character.heightCm")}
              className="h-7 text-xs"
            />
            <Input
              value={editBodyType}
              onChange={(e) => setEditBodyType(e.target.value)}
              onBlur={() => void handleSave()}
              placeholder={t("character.bodyType")}
              className="h-7 text-xs"
            />
            <Input
              value={editPerformanceStyle}
              onChange={(e) => setEditPerformanceStyle(e.target.value)}
              onBlur={() => void handleSave()}
              placeholder={t("character.performanceStyle")}
              className="col-span-2 h-7 text-xs"
            />
          </div>
        )}
        <div className="space-y-2">
            <InlineModelPicker capability="image" value={imageModelRef} onChange={setImageModelRef} />
            <div className="flex gap-2">
              <Button
                onClick={handleGenerateImage}
                disabled={isGenerating}
                className="flex-1"
                size="sm"
              >
                {isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {isGenerating ? t("common.generating") : t("character.generateImage")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 px-2.5"
                title={t("character.uploadImage")}
                disabled={uploading}
                onClick={() => uploadInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 px-2.5"
                title="Copy image prompt"
                onClick={async () => {
                  const prompt = buildCharacterTurnaroundPrompt(editDesc || editName, editName);
                  await navigator.clipboard.writeText(prompt);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-green-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>
      </div>

      {referenceImage && (
        <Dialog open={lightbox} onOpenChange={setLightbox}>
          <DialogContent className="!max-w-[90vw] !w-[90vw] border-0 bg-transparent p-0 shadow-none" showCloseButton={false}>
            <DialogTitle className="sr-only">{name}</DialogTitle>
            <div className="relative inline-block w-full">
              <img
                src={uploadUrl(referenceImage)}
                alt={name}
                className="w-full max-h-[85vh] object-contain rounded-xl"
              />
              <button
                onClick={() => setLightbox(false)}
                className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors"
              >
                <span className="text-sm leading-none">✕</span>
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Hidden file input for image upload */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadImage}
      />

      <CharacterCostumesDialog
        open={costumesOpen}
        onOpenChange={setCostumesOpen}
        projectId={projectId}
        characterId={id}
        characterName={editName || name}
        onChanged={onUpdate}
      />
    </div>
  );
}

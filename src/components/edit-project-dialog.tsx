"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-fetch";
import { useProjectStore } from "@/stores/project-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";

interface EditProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: {
    id: string;
    title: string;
    idea?: string | null;
    worldSetting?: string | null;
  };
  fetchLatestOnOpen?: boolean;
  onSaved?: (updated: { title: string; idea?: string; worldSetting?: string }) => void;
}

/** Modal dialog for editing a project's title, creative idea, and world setting. */
export function EditProjectDialog({
  open,
  onOpenChange,
  project,
  fetchLatestOnOpen = false,
  onSaved,
}: EditProjectDialogProps) {
  const t = useTranslations("dashboard");
  const tp = useTranslations("project");
  const tc = useTranslations("common");
  const router = useRouter();
  const updateProjectInfo = useProjectStore((s) => s.updateProjectInfo);

  const [title, setTitle] = useState(project.title);
  const [idea, setIdea] = useState(project.idea || "");
  const [worldSetting, setWorldSetting] = useState(project.worldSetting || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(project.title);
    setIdea(project.idea || "");
    setWorldSetting(project.worldSetting || "");

    if (!fetchLatestOnOpen) return;
    let cancelled = false;
    apiFetch(`/api/projects/${project.id}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setTitle(data.title || project.title);
        setIdea(data.idea || "");
        setWorldSetting(data.worldSetting || "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, fetchLatestOnOpen, project.id, project.title, project.idea, project.worldSetting]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || saving) return;

    setSaving(true);
    try {
      const res = await apiFetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          idea: idea.trim(),
          worldSetting: worldSetting.trim(),
        }),
      });
      const updated = await res.json();

      const state = useProjectStore.getState();
      if (state.project?.id === project.id) {
        updateProjectInfo({
          title: updated.title ?? trimmedTitle,
          worldSetting: updated.worldSetting ?? worldSetting.trim(),
          ...(state.currentEpisodeId ? {} : { idea: updated.idea ?? idea.trim() }),
        });
      }

      onSaved?.({
        title: updated.title ?? trimmedTitle,
        idea: updated.idea ?? idea.trim(),
        worldSetting: updated.worldSetting ?? worldSetting.trim(),
      });

      toast.success(tc("saved"));
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      console.error("Edit project error:", err);
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-[--primary]" />
            {t("editProject")}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor={`edit-project-title-${project.id}`}>{tp("title")} *</Label>
            <Input
              id={`edit-project-title-${project.id}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="My Epic Comic..."
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-project-idea-${project.id}`}>{tp("idea")}</Label>
            <Textarea
              id={`edit-project-idea-${project.id}`}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder={tp("scriptIdeaPlaceholder")}
              rows={3}
              className="resize-none"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-project-world-${project.id}`}>{tp("worldSetting")}</Label>
            <Textarea
              id={`edit-project-world-${project.id}`}
              value={worldSetting}
              onChange={(e) => setWorldSetting(e.target.value)}
              placeholder={tp("worldSettingPlaceholder")}
              rows={2}
              className="resize-none"
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              {tc("cancel")}
            </DialogClose>
            <Button type="submit" disabled={saving || !title.trim()}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? tc("saving") : tc("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

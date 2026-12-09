"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-fetch";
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

interface EpisodeOption {
  id: string;
  title: string;
  sequence: number;
}

interface CreateCharacterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  defaultEpisodeId?: string | null;
  episodes?: EpisodeOption[];
  onCreated: () => void;
}

/** Modal dialog for manually creating a main or guest character. */
export function CreateCharacterDialog({
  open,
  onOpenChange,
  projectId,
  defaultEpisodeId = null,
  episodes = [],
  onCreated,
}: CreateCharacterDialogProps) {
  const t = useTranslations("character");
  const te = useTranslations("episode");
  const tc = useTranslations("common");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visualHint, setVisualHint] = useState("");
  const [scope, setScope] = useState<"main" | "guest">("main");
  const [episodeId, setEpisodeId] = useState<string>(defaultEpisodeId || "");
  const [heightCm, setHeightCm] = useState("");
  const [bodyType, setBodyType] = useState("average");
  const [performanceStyle, setPerformanceStyle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setEpisodeId(defaultEpisodeId || "");
    }
  }, [open, defaultEpisodeId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/projects/${projectId}/characters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          visualHint: visualHint.trim(),
          scope,
          episodeId: defaultEpisodeId || (scope === "guest" && episodeId ? episodeId : null),
          heightCm: heightCm ? Number(heightCm) : 0,
          bodyType: bodyType.trim() || "average",
          performanceStyle: performanceStyle.trim(),
        }),
      });
      toast.success(tc("saved"));
      setName("");
      setDescription("");
      setVisualHint("");
      setScope("main");
      setHeightCm("");
      setBodyType("average");
      setPerformanceStyle("");
      onOpenChange(false);
      onCreated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("createFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[--primary]" />
            {t("addCharacter")}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="new-char-name">{t("name")} *</Label>
            <Input
              id="new-char-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("name")}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-char-desc">{t("description")}</Label>
            <Textarea
              id="new-char-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("description")}
              rows={3}
              className="resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-char-hint">{t("visualHint")}</Label>
            <Input
              id="new-char-hint"
              value={visualHint}
              onChange={(e) => setVisualHint(e.target.value)}
              placeholder={t("visualHint")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-char-scope">{t("scope")}</Label>
              <select
                id="new-char-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value === "guest" ? "guest" : "main")}
                className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2.5 text-sm"
              >
                <option value="main">{te("mainCharacter")}</option>
                <option value="guest">{te("guestCharacter")}</option>
              </select>
            </div>
            {!defaultEpisodeId && scope === "guest" && episodes.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="new-char-ep">{te("title")}</Label>
                <select
                  id="new-char-ep"
                  value={episodeId}
                  onChange={(e) => setEpisodeId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[--border-subtle] bg-white px-2.5 text-sm"
                >
                  <option value="">--</option>
                  {episodes.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      EP.{String(ep.sequence).padStart(2, "0")} {ep.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="new-char-height">{t("heightCm")}</Label>
                <Input
                  id="new-char-height"
                  type="number"
                  min={0}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="170"
                />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-char-body">{t("bodyType")}</Label>
              <Input
                id="new-char-body"
                value={bodyType}
                onChange={(e) => setBodyType(e.target.value)}
                placeholder="average"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-char-perf">{t("performanceStyle")}</Label>
              <Input
                id="new-char-perf"
                value={performanceStyle}
                onChange={(e) => setPerformanceStyle(e.target.value)}
                placeholder={t("performanceStyle")}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              {tc("cancel")}
            </DialogClose>
            <Button type="submit" disabled={!name.trim() || submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? tc("saving") : tc("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Shirt, Plus, Trash2, Upload, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface CostumeItem {
  id: string;
  characterId: string;
  name: string;
  description: string | null;
  referenceImage: string | null;
}

interface CharacterCostumesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  characterId: string;
  characterName: string;
  onChanged?: () => void;
}

/** Modal dialog for managing character costumes and optional per-costume reference images. */
export function CharacterCostumesDialog({
  open,
  onOpenChange,
  projectId,
  characterId,
  characterName,
  onChanged,
}: CharacterCostumesDialogProps) {
  const t = useTranslations("character");
  const tc = useTranslations("common");
  const [costumes, setCostumes] = useState<CostumeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetIdRef = useRef<string | null>(null);

  const loadCostumes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/characters/${characterId}/costumes`);
      const data = await res.json();
      setCostumes(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [projectId, characterId, tc]);

  useEffect(() => {
    if (open) {
      void loadCostumes();
    }
  }, [open, loadCostumes]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/characters/${characterId}/costumes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      const created = await res.json();
      setCostumes((prev) => [...prev, created]);
      setNewName("");
      setNewDesc("");
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("createFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdate(costume: CostumeItem) {
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${characterId}/costumes/${costume.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: costume.name, description: costume.description ?? "" }),
        }
      );
      const updated = await res.json();
      setCostumes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      toast.success(tc("saved"));
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("saveFailed"));
    }
  }

  async function handleDelete(costumeId: string) {
    try {
      await apiFetch(
        `/api/projects/${projectId}/characters/${characterId}/costumes/${costumeId}`,
        { method: "DELETE" }
      );
      setCostumes((prev) => prev.filter((c) => c.id !== costumeId));
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("loadFailed"));
    }
  }

  async function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetId = uploadTargetIdRef.current;
    e.target.value = "";
    if (!file || !targetId) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Unsupported image format. Please upload PNG, JPG, or WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image file too large (max 10MB)");
      return;
    }

    setUploadingId(targetId);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${characterId}/costumes/${targetId}/upload`,
        { method: "POST", body: form }
      );
      const updated = await res.json();
      setCostumes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      toast.success(tc("saved"));
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tc("uploadFailed"));
    } finally {
      setUploadingId(null);
      uploadTargetIdRef.current = null;
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shirt className="h-4 w-4 text-[--primary]" />
            {characterName} — {t("costumes")}
          </DialogTitle>
        </DialogHeader>

        <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : costumes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[--border-subtle] py-6 text-center text-xs text-[--text-muted]">
              {t("noCostumes")}
            </p>
          ) : (
            costumes.map((costume) => (
              <div
                key={costume.id}
                className="space-y-2 rounded-xl border border-[--border-subtle] bg-[--surface]/40 p-3"
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={costume.name}
                    onChange={(e) =>
                      setCostumes((prev) =>
                        prev.map((c) => (c.id === costume.id ? { ...c, name: e.target.value } : c))
                      )
                    }
                    className="h-8 text-sm font-medium"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpdate(costume)}
                    title={tc("save")}
                  >
                    <Save className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingId === costume.id}
                    onClick={() => {
                      uploadTargetIdRef.current = costume.id;
                      fileInputRef.current?.click();
                    }}
                    title={t("uploadCostumeImage")}
                  >
                    {uploadingId === costume.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-500 hover:bg-red-50"
                    onClick={() => handleDelete(costume.id)}
                    title={tc("delete")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <Textarea
                  value={costume.description || ""}
                  onChange={(e) =>
                    setCostumes((prev) =>
                      prev.map((c) =>
                        c.id === costume.id ? { ...c, description: e.target.value } : c
                      )
                    )
                  }
                  placeholder={t("costumeDesc")}
                  rows={2}
                  className="resize-none text-xs"
                />
                {costume.referenceImage && (
                  <img
                    src={uploadUrl(costume.referenceImage)}
                    alt={costume.name}
                    className="h-24 w-auto rounded-lg border border-[--border-subtle] object-cover"
                  />
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAdd} className="space-y-2 border-t border-[--border-subtle] pt-3">
          <p className="text-xs font-medium text-[--text-secondary]">{t("addCostume")}</p>
          <div className="flex gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t("costumeName")}
              className="h-8 text-sm"
            />
            <Button type="submit" size="sm" disabled={!newName.trim() || creating}>
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {t("addCostume")}
            </Button>
          </div>
          <Textarea
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder={t("costumeDesc")}
            rows={2}
            className="resize-none text-xs"
          />
        </form>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleUploadFile}
        />
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Save, Loader2, ShieldAlert, ChevronDown } from "lucide-react";
import type { CharacterBible, CharacterRole } from "@/lib/theory/types";
import { buildDefaultCharacterBible } from "@/lib/theory/constants";

const ROLES: CharacterRole[] = [
  "main_hero",
  "main_villain",
  "supporting_hero",
  "supporting_villain",
  "neutral",
  "background",
  "custom",
];

export interface StudioCharacterRow {
  id: string;
  name: string;
  description: string | null;
  visualHint: string | null;
  referenceImage: string | null;
  role: string | null;
  universeName: string | null;
  faction: string | null;
  aliases: string | null;
  bibleJson: string | null;
  bibleVersion: number;
  visualProfileJson: string | null;
  approvalStatus: string;
  approvedAssetId: string | null;
  sourceStoryVersionId: string | null;
  isStale: number;
  assets: Array<{
    id: string;
    viewType: string;
    assetVersion: number;
    isActive: number;
    isMaster: number;
    approvalStatus: string;
    status: string;
    prompt: string;
    fileUrl: string | null;
    sourceType: string;
    modelProvider: string | null;
    modelId: string | null;
  }>;
}

function parseBible(char: StudioCharacterRow): CharacterBible {
  try {
    const parsed = char.bibleJson ? JSON.parse(char.bibleJson) : {};
    return buildDefaultCharacterBible({
      ...parsed,
      name: char.name,
      universe: char.universeName || "",
      role: (char.role as CharacterRole) || "supporting_hero",
    });
  } catch {
    return buildDefaultCharacterBible({
      name: char.name,
      universe: char.universeName || "",
      role: (char.role as CharacterRole) || "supporting_hero",
    });
  }
}

export function CharacterBibleEditor({
  projectId,
  character,
  onSaved,
  onDirtyChange,
}: {
  projectId: string;
  character: StudioCharacterRow;
  onSaved: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const initialBible = parseBible(character);
  const [name, setName] = useState(character.name);
  const [role, setRole] = useState<CharacterRole>(
    (character.role as CharacterRole) || "supporting_hero"
  );
  const [universeName, setUniverseName] = useState(character.universeName || "");
  const [faction, setFaction] = useState(character.faction || "");
  const [aliasesText, setAliasesText] = useState(() => {
    try {
      const arr = JSON.parse(character.aliases || "[]");
      return Array.isArray(arr) ? arr.join(", ") : "";
    } catch {
      return "";
    }
  });
  const [bible, setBible] = useState<CharacterBible>(initialBible);
  const [saving, setSaving] = useState(false);

  const initialSnapshot = useMemo(
    () =>
      JSON.stringify({
        name: character.name,
        role: (character.role as CharacterRole) || "supporting_hero",
        universeName: character.universeName || "",
        faction: character.faction || "",
        aliasesText: (() => {
          try {
            const arr = JSON.parse(character.aliases || "[]");
            return Array.isArray(arr) ? arr.join(", ") : "";
          } catch {
            return "";
          }
        })(),
        bible: initialBible,
      }),
    [character, initialBible]
  );

  const currentSnapshot = JSON.stringify({
    name,
    role,
    universeName,
    faction,
    aliasesText,
    bible,
  });
  const isDirty = currentSnapshot !== initialSnapshot;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  async function handleSave() {
    if (!name.trim()) {
      toast.error("Character name cannot be empty");
      return;
    }
    setSaving(true);
    try {
      const aliases = aliasesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const updatedBible: CharacterBible = {
        ...bible,
        identity: {
          ...bible.identity,
          name: name.trim(),
          universe: universeName.trim(),
          faction: faction.trim(),
          role,
        },
      };

      const res = await apiFetch(
        `/api/projects/${projectId}/characters/${character.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            role,
            universeName: universeName.trim(),
            faction: faction.trim(),
            aliases,
            bible: updatedBible,
            visualProfile: updatedBible.visualIdentity,
            description: `${name.trim()} (${role.replace(/_/g, " ")}) — ${updatedBible.visualIdentity.costumeDescription}`,
            visualHint: `${updatedBible.visualIdentity.faceDescription} ${updatedBible.visualIdentity.colorPalette}`.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save character bible");
      toast.success("Character Bible saved");
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save Bible");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bento-card">
      {/* Sticky Header & Accessible Save Bar */}
      <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-3 rounded-t-[20px] border-b border-[--border-subtle] bg-white/95 px-5 py-3.5 backdrop-blur-md">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-bold text-[--text-primary]">
              {character.name} · Character Bible
            </h3>
            <span className="rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-semibold text-[--text-secondary]">
              v{character.bibleVersion}
            </span>
            {isDirty && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                Unsaved edits
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[--text-secondary]">
            Narrative edits preserve your approved visual reference; identity appearance updates flag sheet review.
          </p>
        </div>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={saving || !isDirty}
          className="shrink-0 gap-1.5 rounded-xl"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          {saving ? "Saving..." : isDirty ? "Save Bible" : "Saved"}
        </Button>
      </div>

      <div className="space-y-5 p-5">
      {character.isStale === 1 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <ShieldAlert className="h-4 w-4 flex-shrink-0" />
          <span>
            Upstream Story Foundation was updated after this character was extracted. Review changes and Save Bible to confirm reconciliation.
          </span>
        </div>
      )}

      {/* Identity & Universe */}
      <details open className="group rounded-2xl border border-[--border-subtle] bg-[#F7F8FA]/40 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wider text-[--text-primary]">
          <span>Identity &amp; Universe</span>
          <ChevronDown className="h-4 w-4 text-[--text-secondary] transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3.5 grid gap-3.5 md:grid-cols-2 text-xs">
          <div className="space-y-1">
            <Label>Character Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="bg-white rounded-xl" />
          </div>
          <div className="space-y-1">
            <Label>Alias / Codename</Label>
            <Input
              value={bible.identity.alias}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  identity: { ...b.identity, alias: e.target.value },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Narrative Role</Label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as CharacterRole)}
              className="select-apple"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>Universe</Label>
            <Input
              value={universeName}
              onChange={(e) => setUniverseName(e.target.value)}
              placeholder="e.g., Universe X"
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Faction / Organization</Label>
            <Input
              value={faction}
              onChange={(e) => setFaction(e.target.value)}
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Known Aliases</Label>
            <Input
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="Comma-separated"
              className="bg-white rounded-xl"
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <Label>Biography</Label>
            <Textarea
              rows={2}
              value={bible.identity.biography}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  identity: { ...b.identity, biography: e.target.value },
                }))
              }
              className="bg-white rounded-xl leading-relaxed"
            />
          </div>
        </div>
      </details>

      {/* Personality & Story Arc */}
      <details open className="group rounded-2xl border border-[--border-subtle] bg-[#F7F8FA]/40 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wider text-[--text-primary]">
          <span>Personality &amp; Story Arc</span>
          <ChevronDown className="h-4 w-4 text-[--text-secondary] transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3.5 grid gap-4 md:grid-cols-2 text-xs">
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Goals &amp; Motivations</Label>
              <Textarea
                rows={2}
                value={bible.personality.motivations}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    personality: { ...b.personality, motivations: e.target.value },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label>Strengths</Label>
              <Input
                value={bible.personality.strengths}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    personality: { ...b.personality, strengths: e.target.value },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label>Weaknesses &amp; Fears</Label>
              <Input
                value={bible.personality.weaknesses}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    personality: { ...b.personality, weaknesses: e.target.value },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label>Dialogue Style</Label>
              <Input
                value={bible.personality.dialogueStyle}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    personality: { ...b.personality, dialogueStyle: e.target.value },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Powers &amp; Abilities</Label>
              <Textarea
                rows={2}
                value={bible.storyInfo.powersAndAbilities}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    storyInfo: {
                      ...b.storyInfo,
                      powersAndAbilities: e.target.value,
                    },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label>Personal Conflicts &amp; Arc</Label>
              <Textarea
                rows={2}
                value={bible.storyInfo.personalConflicts}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    storyInfo: {
                      ...b.storyInfo,
                      personalConflicts: e.target.value,
                    },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label>Universe-Specific Notes</Label>
              <Input
                value={bible.storyInfo.universeDifferences}
                onChange={(e) =>
                  setBible((b) => ({
                    ...b,
                    storyInfo: {
                      ...b.storyInfo,
                      universeDifferences: e.target.value,
                    },
                  }))
                }
                className="bg-white rounded-xl"
              />
            </div>
          </div>
        </div>
      </details>

      {/* Appearance & Costume Canon */}
      <details open className="group rounded-2xl border border-[--border-subtle] bg-[#F7F8FA]/40 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-wider text-[--text-primary]">
          <span>Appearance &amp; Costume Canon (Visual Reference Prompts)</span>
          <ChevronDown className="h-4 w-4 text-[--text-secondary] transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3.5 grid gap-3.5 md:grid-cols-2 text-xs">
          <div className="space-y-1">
            <Label>Face &amp; Expression</Label>
            <Input
              value={bible.visualIdentity.faceDescription}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    faceDescription: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Hair &amp; Eyes</Label>
            <Input
              value={bible.visualIdentity.hairDetails}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    hairDetails: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Height &amp; Build</Label>
            <Input
              value={bible.visualIdentity.heightBuild}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    heightBuild: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Color Palette</Label>
            <Input
              value={bible.visualIdentity.colorPalette}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    colorPalette: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <Label>Costume Description</Label>
            <Textarea
              rows={2}
              value={bible.visualIdentity.costumeDescription}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    costumeDescription: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Distinguishing Marks</Label>
            <Input
              value={bible.visualIdentity.distinguishingFeatures}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    distinguishingFeatures: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <Label>Accessories &amp; Weapons</Label>
            <Input
              value={bible.visualIdentity.accessories}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    accessories: e.target.value,
                  },
                }))
              }
              className="bg-white rounded-xl"
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <Label>Art Style Override</Label>
            <Input
              value={bible.visualIdentity.artStyle}
              onChange={(e) =>
                setBible((b) => ({
                  ...b,
                  visualIdentity: {
                    ...b.visualIdentity,
                    artStyle: e.target.value,
                  },
                }))
              }
              placeholder="e.g., Cinematic Painted Comic, Ink Lineart"
              className="bg-white rounded-xl"
            />
          </div>
        </div>
      </details>
      </div>
    </div>
  );
}

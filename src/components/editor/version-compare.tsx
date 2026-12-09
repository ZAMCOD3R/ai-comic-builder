"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { uploadUrl } from "@/lib/utils/upload-url";
import { apiFetch } from "@/lib/api-fetch";
import {
  type Shot as StoreShot,
  getFirstFrameUrl,
  getSceneRefFrameUrl,
} from "@/stores/project-store";

interface Shot {
  id: string;
  sequence: number;
  firstFrame?: string | null;
  lastFrame?: string | null;
  prompt?: string;
  duration: number;
}

interface Version {
  id: string;
  label: string;
  versionNum: number;
}

interface VersionCompareProps {
  versions: Version[];
  currentVersionId: string | null;
  onVersionChange: (versionId: string) => void;
  getShotsForVersion?: (versionId: string) => Shot[];
  projectId?: string;
  episodeId?: string | null;
  generationMode?: "keyframe" | "reference";
}

export function VersionCompare({
  versions,
  currentVersionId,
  onVersionChange,
  getShotsForVersion,
  projectId,
  episodeId,
  generationMode = "keyframe",
}: VersionCompareProps) {
  const t = useTranslations();
  const [versionAId, setVersionAId] = useState(currentVersionId || versions[0]?.id || "");
  const [versionBId, setVersionBId] = useState(
    versions.find((v) => v.id !== (currentVersionId || versions[0]?.id))?.id ||
      versions[1]?.id ||
      ""
  );
  const [shotsCache, setShotsCache] = useState<Record<string, Shot[]>>({});
  const inFlightRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!projectId || !episodeId) return;
    let cancelled = false;
    const targets = [versionAId, versionBId].filter(Boolean);
    for (const vId of targets) {
      if (shotsCache[vId] || inFlightRef.current.has(vId)) continue;
      inFlightRef.current.add(vId);
      apiFetch(`/api/projects/${projectId}/episodes/${episodeId}?versionId=${vId}`)
        .then(async (res) => {
          if (!res.ok || cancelled) return;
          const data = (await res.json()) as { shots?: StoreShot[] };
          const mapped: Shot[] = (data.shots || []).map((s) => ({
            id: s.id,
            sequence: s.sequence,
            firstFrame:
              generationMode === "reference"
                ? getSceneRefFrameUrl(s) || getFirstFrameUrl(s)
                : getFirstFrameUrl(s),
            lastFrame: null,
            prompt: s.prompt,
            duration: s.duration,
          }));
          if (!cancelled) {
            setShotsCache((prev) => ({ ...prev, [vId]: mapped }));
          }
        })
        .finally(() => {
          inFlightRef.current.delete(vId);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [projectId, episodeId, versionAId, versionBId, generationMode, shotsCache]);

  const shotsA = useMemo(() => {
    if (shotsCache[versionAId]) return shotsCache[versionAId];
    return getShotsForVersion ? getShotsForVersion(versionAId) : [];
  }, [versionAId, shotsCache, getShotsForVersion]);

  const shotsB = useMemo(() => {
    if (shotsCache[versionBId]) return shotsCache[versionBId];
    return getShotsForVersion ? getShotsForVersion(versionBId) : [];
  }, [versionBId, shotsCache, getShotsForVersion]);

  const isLoading = !!(
    projectId &&
    episodeId &&
    ((versionAId && !shotsCache[versionAId]) || (versionBId && !shotsCache[versionBId]))
  );
  const maxLen = Math.max(shotsA.length, shotsB.length);

  if (versions.length < 2) {
    return (
      <div className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
        {t("storyboard.needTwoVersions")}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Version selectors */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">A:</span>
          <select
            value={versionAId}
            onChange={(e) => {
              setVersionAId(e.target.value);
              onVersionChange(e.target.value);
            }}
            className="h-8 rounded-md border bg-background px-2 text-sm"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNum} — {v.label}
              </option>
            ))}
          </select>
        </div>
        <span className="text-muted-foreground">vs</span>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">B:</span>
          <select
            value={versionBId}
            onChange={(e) => setVersionBId(e.target.value)}
            className="h-8 rounded-md border bg-background px-2 text-sm"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.versionNum} — {v.label}
              </option>
            ))}
          </select>
        </div>
        {isLoading && (
          <span className="text-xs text-muted-foreground">{t("storyboard.loadingCompare")}</span>
        )}
      </div>

      {/* Side-by-side comparison */}
      <div className="space-y-4">
        {Array.from({ length: maxLen }, (_, i) => {
          const shotA = shotsA[i];
          const shotB = shotsB[i];
          return (
            <div key={i} className="grid grid-cols-2 gap-4 rounded-lg border p-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>
                    {t("shot.shot")} {i + 1} — v{versions.find((v) => v.id === versionAId)?.versionNum}
                  </span>
                  {shotA ? <span>{shotA.duration}s</span> : null}
                </div>
                {shotA?.firstFrame ? (
                  <img
                    src={uploadUrl(shotA.firstFrame)}
                    alt={`Shot ${i + 1} version A`}
                    className="w-full rounded aspect-video object-cover"
                  />
                ) : (
                  <div className="w-full rounded aspect-video bg-muted flex items-center justify-center text-xs text-muted-foreground">
                    {t("storyboard.noFrame")}
                  </div>
                )}
                {shotA?.prompt && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{shotA.prompt}</p>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>
                    {t("shot.shot")} {i + 1} — v{versions.find((v) => v.id === versionBId)?.versionNum}
                  </span>
                  {shotB ? <span>{shotB.duration}s</span> : null}
                </div>
                {shotB?.firstFrame ? (
                  <img
                    src={uploadUrl(shotB.firstFrame)}
                    alt={`Shot ${i + 1} version B`}
                    className="w-full rounded aspect-video object-cover"
                  />
                ) : (
                  <div className="w-full rounded aspect-video bg-muted flex items-center justify-center text-xs text-muted-foreground">
                    {t("storyboard.noFrame")}
                  </div>
                )}
                {shotB?.prompt && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{shotB.prompt}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

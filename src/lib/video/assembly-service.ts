import fs from "node:fs";
import path from "node:path";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characters,
  dialogues,
  episodes,
  projects,
  shotAssets,
  shots,
  storyboardVersions,
} from "@/lib/db/schema";
import { isSafeUploadPath } from "@/lib/upload-validation";
import {
  assembleVideo,
  probeAudio,
  probeMedia,
  type AssembleResult,
  type CardOptions,
  type SubtitleEntry,
  type TransitionType,
} from "@/lib/video/ffmpeg";

export type GenerationMode = "keyframe" | "reference";

export interface VideoAssemblyOptions {
  burnSubtitles?: boolean;
  bgmVolume?: number;
  titleCard?: {
    enabled: boolean;
    text?: string;
    duration?: number;
  };
  creditsCard?: {
    enabled: boolean;
    text?: string;
    duration?: number;
  };
}

export interface VideoAssemblyRequest {
  projectId: string;
  episodeId?: string;
  versionId?: string;
  generationMode?: GenerationMode;
  options?: VideoAssemblyOptions;
}

export interface VideoAssemblyResult extends AssembleResult {
  projectId: string;
  episodeId?: string;
  versionId: string;
  generationMode: GenerationMode;
  clipCount: number;
}

export class VideoAssemblyError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "VideoAssemblyError";
  }
}

const activeRenders = new Set<string>();
const supportedTransitions = new Set<TransitionType>([
  "cut",
  "dissolve",
  "fade_in",
  "fade_out",
  "wipeleft",
  "slideright",
  "circleopen",
]);

function renderKey(request: VideoAssemblyRequest): string {
  return [
    request.projectId,
    request.episodeId ?? "project",
    request.versionId ?? "latest",
    request.generationMode ?? "stored",
  ].join(":");
}

function toTransition(value: string | null): TransitionType {
  return supportedTransitions.has(value as TransitionType)
    ? (value as TransitionType)
    : "cut";
}

function cardDuration(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(30, Math.max(0.5, value!));
}

function safeStoredPath(storedPath: string): string | null {
  const absolutePath = path.resolve(storedPath);
  return isSafeUploadPath(absolutePath) ? absolutePath : null;
}

function numericRatio(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function resolveBackgroundMusic(
  episodeBgmUrl: string | null | undefined,
  projectBgmUrl: string | null | undefined,
  warnings: string[]
): Promise<string | undefined> {
  const storedPath = episodeBgmUrl?.trim() || projectBgmUrl?.trim();
  if (!storedPath) return undefined;
  const absolutePath = safeStoredPath(storedPath);
  if (!absolutePath || !fs.existsSync(absolutePath)) {
    warnings.push("Configured background music is missing or outside the upload directory.");
    return undefined;
  }
  try {
    await probeAudio(absolutePath);
    return absolutePath;
  } catch (error) {
    warnings.push(
      `Configured background music was skipped. ${error instanceof Error ? error.message : String(error)}`
    );
    return undefined;
  }
}

export async function assembleSelectedVideo(
  request: VideoAssemblyRequest
): Promise<VideoAssemblyResult> {
  const key = renderKey(request);
  if (activeRenders.has(key)) {
    throw new VideoAssemblyError(
      "An export is already running for this selection.",
      409,
      "EXPORT_ALREADY_RUNNING"
    );
  }
  activeRenders.add(key);

  try {
    const [project] = await db
      .select({
        id: projects.id,
        title: projects.title,
        generationMode: projects.generationMode,
        bgmUrl: projects.bgmUrl,
      })
      .from(projects)
      .where(eq(projects.id, request.projectId))
      .limit(1);
    if (!project) {
      throw new VideoAssemblyError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const [episode] = request.episodeId
      ? await db
          .select({
            id: episodes.id,
            title: episodes.title,
            generationMode: episodes.generationMode,
            bgmUrl: episodes.bgmUrl,
          })
          .from(episodes)
          .where(
            and(
              eq(episodes.id, request.episodeId),
              eq(episodes.projectId, request.projectId)
            )
          )
          .limit(1)
      : [];
    if (request.episodeId && !episode) {
      throw new VideoAssemblyError("Episode not found.", 404, "EPISODE_NOT_FOUND");
    }

    const generationMode: GenerationMode =
      request.generationMode ??
      episode?.generationMode ??
      project.generationMode ??
      "keyframe";

    let versionId = request.versionId;
    if (versionId) {
      const [selectedVersion] = await db
        .select({ id: storyboardVersions.id })
        .from(storyboardVersions)
        .where(
          request.episodeId
            ? and(
                eq(storyboardVersions.id, versionId),
                eq(storyboardVersions.projectId, request.projectId),
                eq(storyboardVersions.episodeId, request.episodeId)
              )
            : and(
                eq(storyboardVersions.id, versionId),
                eq(storyboardVersions.projectId, request.projectId)
              )
        )
        .limit(1);
      if (!selectedVersion) {
        throw new VideoAssemblyError(
          "Storyboard version does not belong to the selected project and episode.",
          400,
          "INVALID_STORYBOARD_VERSION"
        );
      }
    } else {
      const [latestVersion] = await db
        .select({ id: storyboardVersions.id })
        .from(storyboardVersions)
        .where(
          request.episodeId
            ? and(
                eq(storyboardVersions.projectId, request.projectId),
                eq(storyboardVersions.episodeId, request.episodeId)
              )
            : eq(storyboardVersions.projectId, request.projectId)
        )
        .orderBy(desc(storyboardVersions.versionNum))
        .limit(1);
      versionId = latestVersion?.id;
    }
    if (!versionId) {
      throw new VideoAssemblyError(
        "No storyboard version is available for export.",
        400,
        "STORYBOARD_VERSION_REQUIRED"
      );
    }

    const selectedShots = await db
      .select()
      .from(shots)
      .where(
        request.episodeId
          ? and(
              eq(shots.projectId, request.projectId),
              eq(shots.episodeId, request.episodeId),
              eq(shots.versionId, versionId)
            )
          : and(
              eq(shots.projectId, request.projectId),
              eq(shots.versionId, versionId)
            )
      )
      .orderBy(asc(shots.sequence));
    if (selectedShots.length === 0) {
      throw new VideoAssemblyError(
        "The selected storyboard version has no shots.",
        400,
        "NO_SHOTS"
      );
    }

    const requiredAssetType =
      generationMode === "reference" ? "reference_video" : "keyframe_video";
    const selectedAssets = await db
      .select()
      .from(shotAssets)
      .where(
        and(
          inArray(
            shotAssets.shotId,
            selectedShots.map((shot) => shot.id)
          ),
          eq(shotAssets.type, requiredAssetType),
          eq(shotAssets.sequenceInType, 0),
          eq(shotAssets.isActive, 1)
        )
      );
    const assetByShot = new Map(
      selectedAssets.map((asset) => [asset.shotId, asset])
    );

    const missingShots: Array<{
      shotId: string;
      sequence: number;
      reason: string;
    }> = [];
    const videoPaths: string[] = [];
    for (const shot of selectedShots) {
      const asset = assetByShot.get(shot.id);
      if (!asset || asset.status !== "completed" || !asset.fileUrl) {
        missingShots.push({
          shotId: shot.id,
          sequence: shot.sequence,
          reason: asset?.status === "failed" ? "failed" : "missing",
        });
        continue;
      }
      const absolutePath = safeStoredPath(asset.fileUrl);
      if (!absolutePath || !fs.existsSync(absolutePath)) {
        missingShots.push({
          shotId: shot.id,
          sequence: shot.sequence,
          reason: "file_not_found",
        });
        continue;
      }
      try {
        await probeMedia(absolutePath);
        videoPaths.push(absolutePath);
      } catch {
        missingShots.push({
          shotId: shot.id,
          sequence: shot.sequence,
          reason: "invalid_media",
        });
      }
    }
    if (missingShots.length > 0) {
      throw new VideoAssemblyError(
        "Every shot must have a valid completed video in the selected generation mode.",
        422,
        "INCOMPLETE_SHOTS",
        { generationMode, missingShots }
      );
    }

    const transitionWarnings: string[] = [];
    const transitions = selectedShots.slice(0, -1).map((shot, index) => {
      const nextShot = selectedShots[index + 1];
      const requested =
        shot.transitionOut && shot.transitionOut !== "cut"
          ? shot.transitionOut
          : nextShot?.transitionIn || "cut";
      const transition = toTransition(requested);
      if (transition === "cut" && requested !== "cut") {
        transitionWarnings.push(
          `Unsupported transition "${requested}" on shot ${shot.sequence} was replaced with a cut.`
        );
      }
      return transition;
    });

    const dialogueRows = await db
      .select({
        shotId: dialogues.shotId,
        text: dialogues.text,
        characterName: characters.name,
        sequence: dialogues.sequence,
        startRatio: dialogues.startRatio,
        endRatio: dialogues.endRatio,
      })
      .from(dialogues)
      .innerJoin(characters, eq(dialogues.characterId, characters.id))
      .where(
        inArray(
          dialogues.shotId,
          selectedShots.map((shot) => shot.id)
        )
      )
      .orderBy(asc(dialogues.sequence));
    const dialogueByShot = new Map<string, typeof dialogueRows>();
    for (const dialogue of dialogueRows) {
      const rows = dialogueByShot.get(dialogue.shotId) ?? [];
      rows.push(dialogue);
      dialogueByShot.set(dialogue.shotId, rows);
    }

    const subtitles: SubtitleEntry[] = [];
    selectedShots.forEach((shot, clipIndex) => {
      const shotDialogues = dialogueByShot.get(shot.id) ?? [];
      shotDialogues
        .sort((left, right) => left.sequence - right.sequence)
        .forEach((dialogue, dialogueSequence) => {
          subtitles.push({
            text: `${dialogue.characterName}: ${dialogue.text}`,
            clipIndex,
            dialogueSequence,
            dialogueCount: shotDialogues.length,
            startRatio: numericRatio(dialogue.startRatio),
            endRatio: numericRatio(dialogue.endRatio),
          });
        });
    });

    const warnings = [...transitionWarnings];
    const bgmPath = await resolveBackgroundMusic(
      episode?.bgmUrl,
      project.bgmUrl,
      warnings
    );
    const titleText = request.options?.titleCard?.text?.trim();
    const creditsText = request.options?.creditsCard?.text?.trim();
    const titleCard: CardOptions | undefined =
      request.options?.titleCard?.enabled
        ? {
            text: titleText || episode?.title || project.title,
            duration: cardDuration(
              request.options.titleCard.duration,
              3
            ),
          }
        : undefined;
    const creditsCard: CardOptions | undefined =
      request.options?.creditsCard?.enabled && creditsText
        ? {
            text: creditsText,
            duration: cardDuration(
              request.options.creditsCard.duration,
              2
            ),
          }
        : undefined;

    const result = await assembleVideo({
      videoPaths,
      subtitles,
      projectId: request.projectId,
      outputKey: [
        request.projectId,
        request.episodeId ?? "project",
        versionId,
        generationMode,
      ].join("-"),
      transitions,
      bgmPath,
      bgmVolume: request.options?.bgmVolume,
      burnSubtitles: request.options?.burnSubtitles,
      titleCard,
      creditsCard,
    });
    result.warnings.unshift(...warnings);

    if (request.episodeId) {
      await db
        .update(episodes)
        .set({
          status: "completed",
          finalVideoUrl: result.videoPath,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(episodes.id, request.episodeId),
            eq(episodes.projectId, request.projectId)
          )
        );
    } else {
      await db
        .update(projects)
        .set({
          status: "completed",
          finalVideoUrl: result.videoPath,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, request.projectId));
    }

    return {
      ...result,
      projectId: request.projectId,
      episodeId: request.episodeId,
      versionId,
      generationMode,
      clipCount: selectedShots.length,
    };
  } finally {
    activeRenders.delete(key);
  }
}

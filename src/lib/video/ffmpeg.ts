import ffmpeg from "fluent-ffmpeg";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";

const uploadDir = process.env.UPLOAD_DIR || "./uploads";
const DEFAULT_XFADE_DURATION = 0.5;
const DEFAULT_FRAME_RATE = 30;

export type TransitionType =
  | "cut"
  | "dissolve"
  | "fade_in"
  | "fade_out"
  | "wipeleft"
  | "slideright"
  | "circleopen";

export interface SubtitleEntry {
  text: string;
  clipIndex: number;
  dialogueSequence: number;
  dialogueCount: number;
  startRatio?: number;
  endRatio?: number;
}

export interface CardOptions {
  text: string;
  duration: number;
  fontSize?: number;
  bgColor?: string;
  textColor?: string;
}

export interface AssembleParams {
  videoPaths: string[];
  subtitles: SubtitleEntry[];
  projectId: string;
  outputKey?: string;
  transitions?: TransitionType[];
  titleCard?: CardOptions;
  creditsCard?: CardOptions;
  bgmPath?: string;
  bgmVolume?: number;
  burnSubtitles?: boolean;
}

export interface MediaProbe {
  duration: number;
  width: number;
  height: number;
  frameRate: number;
  videoCodec: string;
  pixelFormat: string;
  hasAudio: boolean;
  audioCodec?: string;
}

export interface AudioProbe {
  duration: number;
  audioCodec: string;
}

export interface AssembleResult {
  videoPath: string;
  srtPath?: string;
  subtitleBurned: boolean;
  warnings: string[];
  duration: number;
  width: number;
  height: number;
  frameRate: number;
  videoCodec: string;
  pixelFormat: string;
  hasAudio: boolean;
  audioCodec?: string;
}

interface TimelineResult {
  clipStarts: number[];
  duration: number;
  transitionDurations: number[];
}

function runCommand(command: ffmpeg.FfmpegCommand, prefix: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let commandLine = "";
    const stderrLines: string[] = [];
    command
      .on("start", (value) => {
        commandLine = value;
      })
      .on("stderr", (line) => {
        stderrLines.push(line);
        if (stderrLines.length > 20) stderrLines.shift();
      })
      .on("end", () => resolve())
      .on("error", (error) => {
        const detail = stderrLines.join("\n").trim();
        reject(
          new Error(
            `${prefix}: ${error.message}${detail ? `\n${detail}` : ""}${commandLine ? `\nCommand: ${commandLine}` : ""}`
          )
        );
      })
      .run();
  });
}

function runFfmpegArgs(args: string[], prefix: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.FFMPEG_PATH || "ffmpeg",
      ["-hide_banner", "-y", ...args],
      { maxBuffer: 10 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) {
          const detail = stderr.trim().split(/\r?\n/).slice(-8).join("\n");
          reject(
            new Error(`${prefix}: ${detail || error.message}`)
          );
          return;
        }
        resolve();
      }
    );
  });
}

function parseFrameRate(value?: string): number {
  if (!value) return DEFAULT_FRAME_RATE;
  const [numeratorText, denominatorText] = value.split("/");
  const numerator = Number(numeratorText);
  const denominator = Number(denominatorText ?? "1");
  const rate = denominator > 0 ? numerator / denominator : Number.NaN;
  return Number.isFinite(rate) && rate >= 1 && rate <= 120
    ? rate
    : DEFAULT_FRAME_RATE;
}

function evenDimension(value: number): number {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

export async function probeMedia(mediaPath: string): Promise<MediaProbe> {
  const absolutePath = path.resolve(mediaPath);
  const metadata = await new Promise<ffmpeg.FfprobeData>((resolve, reject) => {
    ffmpeg.ffprobe(absolutePath, (error, data) => {
      if (error) {
        reject(new Error(`FFprobe failed for ${absolutePath}: ${error.message}`));
        return;
      }
      resolve(data);
    });
  });

  const videoStream = metadata.streams.find(
    (stream) => stream.codec_type === "video"
  );
  if (!videoStream) {
    throw new Error(`No video stream found in ${absolutePath}`);
  }

  const audioStream = metadata.streams.find(
    (stream) => stream.codec_type === "audio"
  );
  const duration = Number(videoStream.duration ?? metadata.format.duration ?? 0);
  const width = Number(videoStream.width ?? 0);
  const height = Number(videoStream.height ?? 0);
  if (!Number.isFinite(duration) || duration <= 0 || width <= 0 || height <= 0) {
    throw new Error(`Invalid media duration or dimensions in ${absolutePath}`);
  }

  return {
    duration,
    width,
    height,
    frameRate: parseFrameRate(
      videoStream.avg_frame_rate || videoStream.r_frame_rate
    ),
    videoCodec: videoStream.codec_name || "unknown",
    pixelFormat: videoStream.pix_fmt || "unknown",
    hasAudio: Boolean(audioStream),
    audioCodec: audioStream?.codec_name,
  };
}

export async function probeAudio(mediaPath: string): Promise<AudioProbe> {
  const absolutePath = path.resolve(mediaPath);
  const metadata = await new Promise<ffmpeg.FfprobeData>((resolve, reject) => {
    ffmpeg.ffprobe(absolutePath, (error, data) => {
      if (error) {
        reject(new Error(`FFprobe failed for ${absolutePath}: ${error.message}`));
        return;
      }
      resolve(data);
    });
  });
  const audioStream = metadata.streams.find(
    (stream) => stream.codec_type === "audio"
  );
  const duration = Number(audioStream?.duration ?? metadata.format.duration ?? 0);
  if (!audioStream || !Number.isFinite(duration) || duration <= 0) {
    throw new Error(`No valid audio stream found in ${absolutePath}`);
  }
  return {
    duration,
    audioCodec: audioStream.codec_name || "unknown",
  };
}

function escapeFilterPath(filePath: string): string {
  return path
    .resolve(filePath)
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "'\\''");
}

function safeColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  return /^(#[0-9a-fA-F]{6}|[a-zA-Z]+)$/.test(value) ? value : fallback;
}

export async function generateTitleCard(
  text: string,
  duration: number,
  outputDir: string,
  options?: {
    fontSize?: number;
    bgColor?: string;
    textColor?: string;
    width?: number;
    height?: number;
    frameRate?: number;
  }
): Promise<string> {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("Card duration must be greater than zero");
  }

  const width = evenDimension(options?.width ?? 1920);
  const height = evenDimension(options?.height ?? 1080);
  const frameRate = options?.frameRate ?? DEFAULT_FRAME_RATE;
  const fontSize = Math.max(12, Math.min(240, options?.fontSize ?? 48));
  const bgColor = safeColor(options?.bgColor, "black");
  const textColor = safeColor(options?.textColor, "white");
  const cardId = genId();
  const cardPath = path.resolve(outputDir, `card-${cardId}.mp4`);
  const textPath = path.resolve(outputDir, `card-${cardId}.txt`);
  fs.writeFileSync(textPath, text, "utf8");

  const drawText = [
    `textfile='${escapeFilterPath(textPath)}'`,
    `fontsize=${fontSize}`,
    `fontcolor=${textColor}`,
    "x=(w-text_w)/2",
    "y=(h-text_h)/2",
  ].join(":");

  await runFfmpegArgs(
    [
      "-f",
      "lavfi",
      "-i",
      `color=c=${bgColor}:s=${width}x${height}:r=${frameRate}:d=${duration}`,
      "-f",
      "lavfi",
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-vf",
      `drawtext=${drawText},format=yuv420p`,
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-t",
      String(duration),
      "-shortest",
      "-movflags",
      "+faststart",
      cardPath,
    ],
    "Title or credits card generation failed"
  );
  return cardPath;
}

async function normalizeClip(
  sourcePath: string,
  sourceProbe: MediaProbe,
  outputPath: string,
  width: number,
  height: number,
  frameRate: number
): Promise<void> {
  const videoFilter = [
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
    "setsar=1",
    `fps=${frameRate}`,
    "format=yuv420p",
    "setpts=PTS-STARTPTS",
  ].join(",");
  const args = ["-i", path.resolve(sourcePath)];
  if (!sourceProbe.hasAudio) {
    args.push(
      "-f",
      "lavfi",
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=48000"
    );
  }
  args.push(
      "-map",
      "0:v:0",
      "-map",
      sourceProbe.hasAudio ? "0:a:0" : "1:a:0",
      "-vf",
      videoFilter,
      "-af",
      "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-t",
      sourceProbe.duration.toFixed(6),
      "-shortest",
      "-movflags",
      "+faststart",
      outputPath
  );
  await runFfmpegArgs(
    args,
    `Media normalization failed for ${sourcePath}`
  );
}

function transitionName(transition: TransitionType): string {
  return transition === "fade_in" || transition === "fade_out"
    ? "fade"
    : transition;
}

function effectiveTransitionDuration(
  transition: TransitionType,
  previousDuration: number,
  nextDuration: number
): number {
  if (transition === "cut") return 0;
  const maximum = Math.min(
    DEFAULT_XFADE_DURATION,
    previousDuration / 2,
    nextDuration / 2
  );
  return maximum >= 0.1 ? maximum : 0;
}

function buildTimeline(
  durations: number[],
  transitions: TransitionType[]
): TimelineResult {
  if (durations.length === 0) {
    return { clipStarts: [], duration: 0, transitionDurations: [] };
  }

  const clipStarts = [0];
  const transitionDurations: number[] = [];
  let timelineDuration = durations[0];
  for (let index = 0; index < durations.length - 1; index++) {
    const overlap = effectiveTransitionDuration(
      transitions[index] ?? "cut",
      durations[index],
      durations[index + 1]
    );
    transitionDurations.push(overlap);
    clipStarts.push(timelineDuration - overlap);
    timelineDuration += durations[index + 1] - overlap;
  }
  return { clipStarts, duration: timelineDuration, transitionDurations };
}

function concatListEntry(filePath: string): string {
  const normalized = path.resolve(filePath).replace(/\\/g, "/");
  return `file '${normalized.replace(/'/g, "'\\''")}'`;
}

async function concatWithCuts(
  videoPaths: string[],
  outputPath: string,
  tempDir: string
): Promise<void> {
  const listPath = path.resolve(tempDir, `concat-${genId()}.txt`);
  fs.writeFileSync(
    listPath,
    videoPaths.map(concatListEntry).join("\n"),
    "utf8"
  );
  const command = ffmpeg()
    .input(listPath)
    .inputOptions(["-f", "concat", "-safe", "0"])
    .outputOptions(["-c", "copy", "-movflags", "+faststart"])
    .output(outputPath);
  await runCommand(command, "FFmpeg hard-cut concat failed");
}

async function concatWithMixedTransitions(
  videoPaths: string[],
  transitions: TransitionType[],
  timeline: TimelineResult,
  outputPath: string
): Promise<void> {
  const command = ffmpeg();
  videoPaths.forEach((videoPath) => command.input(path.resolve(videoPath)));

  const filters: string[] = [];
  for (let index = 0; index < videoPaths.length; index++) {
    filters.push(
      `[${index}:v]settb=AVTB,setpts=PTS-STARTPTS[v${index}base]`,
      `[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a${index}base]`
    );
  }

  let previousVideo = "v0base";
  let previousAudio = "a0base";
  for (let index = 0; index < videoPaths.length - 1; index++) {
    const nextVideo = `v${index + 1}base`;
    const nextAudio = `a${index + 1}base`;
    const outputVideo =
      index === videoPaths.length - 2 ? "vout" : `vchain${index}`;
    const outputAudio =
      index === videoPaths.length - 2 ? "aout" : `achain${index}`;
    const overlap = timeline.transitionDurations[index];
    const requested = transitions[index] ?? "cut";

    if (requested === "cut" || overlap === 0) {
      filters.push(
        `[${previousVideo}][${nextVideo}]concat=n=2:v=1:a=0[${outputVideo}]`,
        `[${previousAudio}][${nextAudio}]concat=n=2:v=0:a=1[${outputAudio}]`
      );
    } else {
      const offset = timeline.clipStarts[index + 1];
      filters.push(
        `[${previousVideo}][${nextVideo}]xfade=transition=${transitionName(requested)}:duration=${overlap.toFixed(6)}:offset=${offset.toFixed(6)}[${outputVideo}]`,
        `[${previousAudio}][${nextAudio}]acrossfade=d=${overlap.toFixed(6)}:c1=tri:c2=tri[${outputAudio}]`
      );
    }
    previousVideo = outputVideo;
    previousAudio = outputAudio;
  }

  command
    .complexFilter(filters)
    .outputOptions([
      "-map",
      "[vout]",
      "-map",
      "[aout]",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
    ])
    .output(outputPath);
  await runCommand(command, "FFmpeg mixed transition assembly failed");
}

function formatSrtTime(seconds: number): string {
  const safeSeconds = Math.max(0, seconds);
  const totalMilliseconds = Math.round(safeSeconds * 1000);
  const milliseconds = totalMilliseconds % 1000;
  const totalSeconds = Math.floor(totalMilliseconds / 1000);
  const wholeSeconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")},${String(milliseconds).padStart(3, "0")}`;
}

function generateSrtFile(
  subtitles: SubtitleEntry[],
  shotStarts: number[],
  shotDurations: number[],
  outputPath: string,
  warnings: string[]
): string | undefined {
  const entries: string[] = [];
  for (const subtitle of subtitles) {
    const clipStart = shotStarts[subtitle.clipIndex];
    const clipDuration = shotDurations[subtitle.clipIndex];
    if (
      clipStart === undefined ||
      !Number.isFinite(clipDuration) ||
      clipDuration <= 0
    ) {
      warnings.push(
        `Subtitle skipped because clip ${subtitle.clipIndex + 1} has no valid timeline segment.`
      );
      continue;
    }

    const explicitTiming =
      Number.isFinite(subtitle.startRatio) &&
      Number.isFinite(subtitle.endRatio) &&
      subtitle.startRatio! >= 0 &&
      subtitle.endRatio! <= 1 &&
      subtitle.startRatio! < subtitle.endRatio!;
    let startRatio: number;
    let endRatio: number;
    if (explicitTiming) {
      startRatio = subtitle.startRatio!;
      endRatio = subtitle.endRatio!;
    } else {
      const dialogueCount = Math.max(1, subtitle.dialogueCount);
      startRatio = subtitle.dialogueSequence / dialogueCount;
      endRatio = (subtitle.dialogueSequence + 1) / dialogueCount;
      if (
        subtitle.startRatio !== undefined ||
        subtitle.endRatio !== undefined
      ) {
        warnings.push(
          `Invalid subtitle ratios were replaced with automatic timing for clip ${subtitle.clipIndex + 1}.`
        );
      }
    }

    const startTime = clipStart + clipDuration * startRatio;
    const endTime = Math.max(
      startTime + 0.05,
      clipStart + clipDuration * endRatio
    );
    entries.push(
      `${entries.length + 1}\n${formatSrtTime(startTime)} --> ${formatSrtTime(endTime)}\n${subtitle.text}\n`
    );
  }

  if (entries.length === 0) return undefined;
  const srtPath = outputPath.replace(/\.mp4$/i, ".srt");
  fs.writeFileSync(srtPath, entries.join("\n"), "utf8");
  return srtPath;
}

async function burnSubtitles(
  inputPath: string,
  srtPath: string,
  outputPath: string
): Promise<void> {
  const command = ffmpeg()
    .input(inputPath)
    .outputOptions([
      "-vf",
      `subtitles='${escapeFilterPath(srtPath)}'`,
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
    ])
    .output(outputPath);
  await runCommand(command, "Subtitle burn failed");
}

async function mixBackgroundMusic(
  inputPath: string,
  bgmPath: string,
  volume: number,
  outputPath: string
): Promise<void> {
  const command = ffmpeg()
    .input(inputPath)
    .input(path.resolve(bgmPath))
    .inputOptions(["-stream_loop", "-1"])
    .complexFilter([
      `[1:a]volume=${volume.toFixed(3)},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[bgm]`,
      "[0:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]",
    ])
    .outputOptions([
      "-map",
      "0:v:0",
      "-map",
      "[aout]",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-shortest",
      "-movflags",
      "+faststart",
    ])
    .output(outputPath);
  await runCommand(command, "Background music mix failed");
}

async function stripSyntheticAudio(
  inputPath: string,
  outputPath: string
): Promise<void> {
  const command = ffmpeg()
    .input(inputPath)
    .outputOptions([
      "-map",
      "0:v:0",
      "-c:v",
      "copy",
      "-an",
      "-movflags",
      "+faststart",
    ])
    .output(outputPath);
  await runCommand(command, "Synthetic audio removal failed");
}

export async function assembleVideo(
  params: AssembleParams
): Promise<AssembleResult> {
  if (params.videoPaths.length === 0) {
    throw new Error("No video clips to assemble");
  }

  const warnings: string[] = [];
  const outputDir = path.resolve(uploadDir, "videos");
  const renderId = genId();
  const tempDir = path.resolve(outputDir, ".tmp", renderId);
  fs.mkdirSync(tempDir, { recursive: true });
  const safeOutputKey = (params.outputKey || params.projectId)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 120);
  const finalVideoPath = path.resolve(
    outputDir,
    `${safeOutputKey}-final-${renderId}.mp4`
  );
  let finalSrtPath: string | undefined;
  let subtitleBurned = false;

  try {
    const sourceProbes = await Promise.all(params.videoPaths.map(probeMedia));
    const targetWidth = evenDimension(sourceProbes[0].width);
    const targetHeight = evenDimension(sourceProbes[0].height);
    const targetFrameRate = sourceProbes[0].frameRate;
    const hasSourceAudio = sourceProbes.some((probe) => probe.hasAudio);

    const normalizedPaths: string[] = [];
    const shotDurations: number[] = [];
    for (let index = 0; index < params.videoPaths.length; index++) {
      const normalizedPath = path.resolve(tempDir, `normalized-${index}.mp4`);
      await normalizeClip(
        params.videoPaths[index],
        sourceProbes[index],
        normalizedPath,
        targetWidth,
        targetHeight,
        targetFrameRate
      );
      const normalizedProbe = await probeMedia(normalizedPath);
      normalizedPaths.push(normalizedPath);
      shotDurations.push(normalizedProbe.duration);
    }

    const allPaths = [...normalizedPaths];
    const allDurations = [...shotDurations];
    const allTransitions: TransitionType[] = [
      ...(params.transitions ??
        new Array(Math.max(normalizedPaths.length - 1, 0)).fill("cut")),
    ];
    let shotIndexOffset = 0;

    if (params.titleCard) {
      const titlePath = await generateTitleCard(
        params.titleCard.text,
        params.titleCard.duration,
        tempDir,
        {
          fontSize: params.titleCard.fontSize,
          bgColor: params.titleCard.bgColor,
          textColor: params.titleCard.textColor,
          width: targetWidth,
          height: targetHeight,
          frameRate: targetFrameRate,
        }
      );
      const titleProbe = await probeMedia(titlePath);
      allPaths.unshift(titlePath);
      allDurations.unshift(titleProbe.duration);
      allTransitions.unshift("cut");
      shotIndexOffset = 1;
    }

    if (params.creditsCard) {
      const creditsPath = await generateTitleCard(
        params.creditsCard.text,
        params.creditsCard.duration,
        tempDir,
        {
          fontSize: params.creditsCard.fontSize,
          bgColor: params.creditsCard.bgColor,
          textColor: params.creditsCard.textColor,
          width: targetWidth,
          height: targetHeight,
          frameRate: targetFrameRate,
        }
      );
      const creditsProbe = await probeMedia(creditsPath);
      allPaths.push(creditsPath);
      allDurations.push(creditsProbe.duration);
      allTransitions.push("cut");
    }

    if (allTransitions.length !== Math.max(allPaths.length - 1, 0)) {
      throw new Error("Transition count does not match the selected clip sequence");
    }

    const timeline = buildTimeline(allDurations, allTransitions);
    allTransitions.forEach((transition, index) => {
      if (transition !== "cut" && timeline.transitionDurations[index] === 0) {
        warnings.push(
          `Transition ${index + 1} was replaced with a cut because an adjacent clip was too short.`
        );
      }
    });

    const assembledPath = path.resolve(tempDir, "assembled.mp4");
    if (allPaths.length === 1) {
      fs.copyFileSync(allPaths[0], assembledPath);
    } else if (
      allTransitions.every(
        (transition, index) =>
          transition === "cut" || timeline.transitionDurations[index] === 0
      )
    ) {
      await concatWithCuts(allPaths, assembledPath, tempDir);
    } else {
      await concatWithMixedTransitions(
        allPaths,
        allTransitions,
        timeline,
        assembledPath
      );
    }

    const shotStarts = shotDurations.map(
      (_, index) => timeline.clipStarts[index + shotIndexOffset]
    );
    const temporarySrtPath = generateSrtFile(
      params.subtitles,
      shotStarts,
      shotDurations,
      path.resolve(tempDir, "final.mp4"),
      warnings
    );

    let currentPath = assembledPath;
    if (temporarySrtPath && params.burnSubtitles !== false) {
      const subtitledPath = path.resolve(tempDir, "subtitled.mp4");
      try {
        await burnSubtitles(currentPath, temporarySrtPath, subtitledPath);
        currentPath = subtitledPath;
        subtitleBurned = true;
      } catch (error) {
        warnings.push(
          `Subtitle burn failed. The external SRT file was preserved. ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }

    if (params.bgmPath) {
      const bgmVolume = Math.min(1, Math.max(0, params.bgmVolume ?? 0.3));
      const mixedPath = path.resolve(tempDir, "mixed.mp4");
      await mixBackgroundMusic(
        currentPath,
        params.bgmPath,
        bgmVolume,
        mixedPath
      );
      currentPath = mixedPath;
    } else if (!hasSourceAudio) {
      const videoOnlyPath = path.resolve(tempDir, "video-only.mp4");
      await stripSyntheticAudio(currentPath, videoOnlyPath);
      currentPath = videoOnlyPath;
    }

    await probeMedia(currentPath);
    fs.renameSync(currentPath, finalVideoPath);
    const finalProbe = await probeMedia(finalVideoPath);

    if (temporarySrtPath) {
      finalSrtPath = finalVideoPath.replace(/\.mp4$/i, ".srt");
      fs.copyFileSync(temporarySrtPath, finalSrtPath);
    }

    return {
      videoPath: path.relative(process.cwd(), finalVideoPath),
      srtPath: finalSrtPath
        ? path.relative(process.cwd(), finalSrtPath)
        : undefined,
      subtitleBurned,
      warnings,
      duration: finalProbe.duration,
      width: finalProbe.width,
      height: finalProbe.height,
      frameRate: finalProbe.frameRate,
      videoCodec: finalProbe.videoCodec,
      pixelFormat: finalProbe.pixelFormat,
      hasAudio: finalProbe.hasAudio,
      audioCodec: finalProbe.audioCodec,
    };
  } catch (error) {
    if (fs.existsSync(finalVideoPath)) {
      fs.unlinkSync(finalVideoPath);
    }
    if (finalSrtPath && fs.existsSync(finalSrtPath)) {
      fs.unlinkSync(finalSrtPath);
    }
    throw error;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

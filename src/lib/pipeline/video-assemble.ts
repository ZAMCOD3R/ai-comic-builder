import type { Task } from "@/lib/task-queue";
import {
  assembleSelectedVideo,
  type GenerationMode,
  type VideoAssemblyOptions,
} from "@/lib/video/assembly-service";

interface VideoAssemblyTaskPayload {
  projectId?: string;
  episodeId?: string;
  versionId?: string;
  generationMode?: GenerationMode;
  options?: VideoAssemblyOptions;
}

export async function handleVideoAssemble(task: Task) {
  const payload = (task.payload ?? {}) as VideoAssemblyTaskPayload;
  const projectId = task.projectId ?? payload.projectId;
  const episodeId = task.episodeId ?? payload.episodeId;
  if (!projectId) {
    throw new Error("Video assembly task is missing projectId");
  }

  return assembleSelectedVideo({
    projectId,
    episodeId: episodeId ?? undefined,
    versionId: payload.versionId,
    generationMode: payload.generationMode,
    options: payload.options,
  });
}

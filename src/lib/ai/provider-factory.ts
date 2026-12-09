import { OpenAIProvider } from "./providers/openai";
import { GeminiProvider } from "./providers/gemini";
import { SeedanceProvider } from "./providers/seedance";
import { VeoProvider } from "./providers/veo";
import { KlingImageProvider } from "./providers/kling-image";
import { KlingVideoProvider } from "./providers/kling-video";
import { WanVideoProvider } from "./providers/wan-video";
import { UCloudSeedanceProvider } from "./providers/ucloud-seedance";
import { DashScopeImageProvider } from "./providers/dashscope-image";
import { getAIProvider, getVideoProvider } from "./index";
import {
  resolveTaskProvider,
  VERIFIED_PROVIDER_DEFAULTS,
  type AITaskType,
  type AIQualityMode,
} from "./orchestrator";
import type { AIProvider, VideoProvider } from "./types";

interface ProviderConfig {
  protocol: string;
  baseUrl: string;
  apiKey: string;
  secretKey?: string;
  modelId: string;
}

export interface ModelConfigPayload {
  text?: ProviderConfig | null;
  image?: ProviderConfig | null;
  video?: ProviderConfig | null;
  qualityMode?: AIQualityMode;
}

export function createAIProvider(config: ProviderConfig, uploadDir?: string): AIProvider {
  switch (config.protocol) {
    case "openai":
      return new OpenAIProvider({
        apiKey: config.apiKey,
        baseURL: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "gemini":
      return new GeminiProvider({
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "kling":
      return new KlingImageProvider({
        apiKey: config.apiKey,
        secretKey: config.secretKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "dashscope":
      return new DashScopeImageProvider({
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    default:
      throw new Error(`Unsupported AI protocol: ${config.protocol}`);
  }
}

export function createVideoProvider(config: ProviderConfig, uploadDir?: string): VideoProvider {
  switch (config.protocol) {
    case "seedance":
      return new SeedanceProvider({
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "gemini":
      return new VeoProvider({
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "kling":
      return new KlingVideoProvider({
        apiKey: config.apiKey,
        secretKey: config.secretKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "wan":
      return new WanVideoProvider({
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    case "ucloud-seedance":
      return new UCloudSeedanceProvider({
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.modelId,
        ...(uploadDir && { uploadDir }),
      });
    default:
      throw new Error(`Unsupported video protocol: ${config.protocol}`);
  }
}

export function resolveAIProvider(
  modelConfig?: ModelConfigPayload,
  taskType: AITaskType = "narrative_expansion",
  qualityMode?: AIQualityMode
): AIProvider {
  if (modelConfig?.text?.modelId && modelConfig.text.apiKey) {
    return createAIProvider(modelConfig.text);
  }
  try {
    return resolveTaskProvider(taskType, {
      qualityMode: qualityMode ?? modelConfig?.qualityMode ?? "final",
    }).provider;
  } catch {
    return getAIProvider();
  }
}

export function resolveImageProvider(
  modelConfig?: ModelConfigPayload,
  uploadDir?: string,
  taskType: AITaskType = "image_generation"
): AIProvider {
  if (modelConfig?.image?.modelId && modelConfig.image.apiKey) {
    return createAIProvider(modelConfig.image, uploadDir);
  }
  try {
    return resolveTaskProvider(taskType, { uploadDir }).provider;
  } catch {
    return getAIProvider(uploadDir);
  }
}

export function resolveImageCapabilitiesMeta(modelConfig?: ModelConfigPayload): {
  protocol: string;
  modelId: string;
} {
  if (modelConfig?.image?.modelId) {
    return {
      protocol: modelConfig.image.protocol,
      modelId: modelConfig.image.modelId,
    };
  }
  try {
    const resolved = resolveTaskProvider("image_generation");
    return { protocol: resolved.meta.protocol, modelId: resolved.meta.modelId };
  } catch {
    return {
      protocol: "gemini",
      modelId: VERIFIED_PROVIDER_DEFAULTS.gemini.imageModel,
    };
  }
}

export function resolveVideoProvider(modelConfig?: ModelConfigPayload, uploadDir?: string): VideoProvider {
  if (modelConfig?.video) {
    return createVideoProvider(modelConfig.video, uploadDir);
  }
  return getVideoProvider(uploadDir);
}

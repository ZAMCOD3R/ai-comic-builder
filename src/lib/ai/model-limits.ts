export const MODEL_MAX_DURATIONS: Record<string, number> = {
  "veo-2.0-generate-001": 8,
  "veo-3.0-generate-001": 8,
  "veo-3.0-fast-generate-001": 8,
  "veo-3.1-generate-001": 8,
  "veo-3.1-fast-generate-001": 8,
  "kling-v1": 10,
  "kling-v1-5": 10,
  "kling-v2.5-turbo": 10,
  "kling-v3": 15,
  "doubao-seedance-1-5-pro-250528": 12,
  "doubao-seedance-1-5-pro-251215": 12,
  "doubao-seedance-1-0-lite-250528": 5,
  "wan2.7-t2v": 15,
  "wan2.7-r2v": 15,
  "wan2.6-t2v": 15,
  "wan2.6-i2v-flash": 15,
  "wan2.6-i2v": 10,
  "wan2.6-r2v": 10,
  "wan2.6-r2v-flash": 10,
};

/** Family-level fallback: if modelId contains this substring, use this duration */
const FAMILY_MAX_DURATIONS: [string, number][] = [
  ["veo", 8],
  ["kling-v3", 15],
  ["kling", 10],
  ["seedance-1-0", 5],
  ["seedance", 12],
  ["wan2.7", 15],
  ["wan2.6", 15],
  ["wan", 15],
];

export const DEFAULT_MAX_DURATION = 12;

/** Returns the maximum supported video duration (seconds) for the given model ID. Unknown models return 12. */
export function getModelMaxDuration(modelId?: string | null): number {
  if (!modelId) return DEFAULT_MAX_DURATION;

  const lowerModelId = modelId.toLowerCase();

  // Exact match
  if (lowerModelId in MODEL_MAX_DURATIONS) {
    return MODEL_MAX_DURATIONS[lowerModelId];
  }

  // Prefix match
  for (const key of Object.keys(MODEL_MAX_DURATIONS).sort((a, b) => b.length - a.length)) {
    if (lowerModelId.startsWith(key) || key.startsWith(lowerModelId)) {
      return MODEL_MAX_DURATIONS[key];
    }
  }

  // Family substring match (order matters — more specific first)
  for (const [family, duration] of FAMILY_MAX_DURATIONS) {
    if (lowerModelId.includes(family)) {
      return duration;
    }
  }

  return DEFAULT_MAX_DURATION;
}

export interface VideoModelCapabilities {
  supportsDualKeyframe: boolean;
  maxReferenceImages: number;
  maxDuration: number;
}

/**
 * Resolve true provider/model capabilities so callers never silently drop
 * unsupported inputs (e.g. lastFrame on single-frame models or >max reference images).
 */
export function getVideoModelCapabilities(
  protocol?: string | null,
  modelId?: string | null
): VideoModelCapabilities {
  const lowerProto = (protocol || "").toLowerCase();
  const lowerModel = (modelId || "").toLowerCase();
  const maxDuration = getModelMaxDuration(modelId);

  if (lowerProto === "gemini" || lowerModel.includes("veo")) {
    const isVeo30 = lowerModel.includes("3.0") || lowerModel.includes("3-0");
    const isVeo31 = lowerModel.includes("3.1") || lowerModel.includes("3-1");
    return {
      supportsDualKeyframe: !isVeo30,
      maxReferenceImages: isVeo31 ? 3 : 1,
      maxDuration,
    };
  }

  if (lowerProto === "wan" || lowerModel.includes("wan")) {
    const isWan27 = lowerModel.startsWith("wan2.7");
    return {
      supportsDualKeyframe: isWan27,
      maxReferenceImages: isWan27 ? 9 : 1,
      maxDuration,
    };
  }

  if (lowerProto === "seedance" || lowerProto === "ucloud-seedance" || lowerModel.includes("seedance")) {
    const isSeedance2 = lowerModel.includes("seedance-2");
    return {
      supportsDualKeyframe: true,
      maxReferenceImages: isSeedance2 ? 9 : 1,
      maxDuration,
    };
  }

  if (lowerProto === "kling" || lowerModel.includes("kling")) {
    return {
      supportsDualKeyframe: true,
      maxReferenceImages: 1,
      maxDuration,
    };
  }

  return {
    supportsDualKeyframe: true,
    maxReferenceImages: 1,
    maxDuration,
  };
}

export interface ImageModelCapabilities {
  supportsText: boolean;
  supportsImage: boolean;
  supportsReferenceConditioning: boolean;
  maxReferenceImages: number;
  supportedAspectRatios: string[];
  note: string;
}

/**
 * Derive true image-generation capabilities from actual adapter implementations
 * (GeminiProvider, OpenAIProvider, KlingImageProvider, DashScopeImageProvider).
 */
export function getImageModelCapabilities(
  protocol?: string | null,
  modelId?: string | null
): ImageModelCapabilities {
  const lowerProto = (protocol || "").toLowerCase();
  const lowerModel = (modelId || "").toLowerCase();

  if (lowerProto === "gemini") {
    return {
      supportsText: true,
      supportsImage: true,
      supportsReferenceConditioning: true,
      maxReferenceImages: 4,
      supportedAspectRatios: ["1:1", "3:4", "4:3", "16:9", "9:16"],
      note: "Supports multimodal reference image conditioning alongside text instructions.",
    };
  }

  if (lowerProto === "kling") {
    return {
      supportsText: false,
      supportsImage: true,
      supportsReferenceConditioning: false,
      maxReferenceImages: 0,
      supportedAspectRatios: ["1:1", "3:4", "4:3", "16:9", "9:16"],
      note: "Generates images from text prompts with aspect_ratio; reference image conditioning is not passed by this adapter.",
    };
  }

  if (lowerProto === "dashscope") {
    return {
      supportsText: false,
      supportsImage: true,
      supportsReferenceConditioning: false,
      maxReferenceImages: 0,
      supportedAspectRatios: ["1:1", "3:4", "4:3", "16:9", "9:16"],
      note: "Generates images from text prompts and resolved dimensions; reference image conditioning is not passed by this adapter.",
    };
  }

  const isDallE = lowerModel.startsWith("dall-e");
  return {
    supportsText: true,
    supportsImage: true,
    supportsReferenceConditioning: false,
    maxReferenceImages: 0,
    supportedAspectRatios: isDallE
      ? ["1:1", "16:9", "9:16"]
      : ["1:1", "3:4", "4:3", "16:9", "9:16"],
    note: isDallE
      ? "Text-to-image generation with fixed OpenAI size presets (1024x1024, 1792x1024, 1024x1792); no reference-image conditioning."
      : "OpenAI-compatible images.generate accepts prompt, size, and aspect_ratio; reference image conditioning is not sent.",
  };
}

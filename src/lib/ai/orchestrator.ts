import fs from "node:fs";
import path from "node:path";
import type { AIProvider, ImageOptions, TextOptions } from "./types";
import { GeminiProvider } from "./providers/gemini";
import { OpenAIProvider } from "./providers/openai";
import { withAICacheDedupe } from "./cache";

export type ManagedProviderId = "gemini" | "groq" | "openai";
export type AIQualityMode = "draft" | "final";

export type AITaskType =
  | "fast_parse"
  | "narrative_expansion"
  | "creative_suggestions"
  | "character_extract"
  | "world_build"
  | "storybook_plan"
  | "dialogue_write"
  | "qc_analysis"
  | "image_generation"
  | "reference_sheet";

export const VERIFIED_PROVIDER_DEFAULTS = {
  gemini: {
    label: "Google Gemini (AI Studio)",
    textModel: "gemini-3.5-flash-lite",
    proTextModel: "gemini-3.5-flash",
    imageModel: "gemini-3.1-flash-image",
    proImageModel: "gemini-3.1-flash-image",
    supportedTasks: [
      "Character Portraits & Turnaround Sheets",
      "Scene & Panel Illustrations (with Reference Conditioning)",
      "Visual Storybook Cover Art",
      "Multilingual Story & Narrative Generation",
    ],
  },
  groq: {
    label: "Groq Cloud (Fast Text Inference)",
    baseUrl: "https://api.groq.com/openai/v1",
    textModel: "openai/gpt-oss-120b",
    fastModel: "openai/gpt-oss-20b",
    supportedTasks: [
      "Fast Theory & Idea Parsing",
      "Character Role & Universe Extraction",
      "World Bible Extraction",
      "Dialogue Drafts & Fast Quality Checks",
    ],
  },
  openai: {
    label: "OpenAI (Narrative & Optional Image)",
    baseUrl: "https://api.openai.com/v1",
    textModel: "gpt-4o-mini",
    miniTextModel: "gpt-4o-mini",
    imageModel: "gpt-image-2",
    supportedTasks: [
      "Short-Idea Expansion & Cohesive Narrative Arc",
      "Creative Plot Suggestions",
      "Editorial Storybook Block Planning",
      "Dialogue Polish & Prompt Enhancement",
    ],
  },
} as const;

export interface ProviderTestResult {
  provider: ManagedProviderId;
  configured: boolean;
  connectionVerified: boolean;
  textVerified: boolean;
  imageVerified: boolean;
  selectedModel: string;
  availableModelsSample: string[];
  checkedAt: string;
  error?: string;
}

const lastChecks: Partial<Record<ManagedProviderId, ProviderTestResult>> = {};

function parseEnvFileFallback(keyName: string): string {
  try {
    const envPath = path.resolve(process.cwd(), ".env.local");
    if (fs.existsSync(envPath)) {
      const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const idx = line.indexOf("=");
        if (idx > 0 && line.slice(0, idx).trim() === keyName) {
          const val = line.slice(idx + 1).trim();
          if (val) return val;
        }
      }
    }
  } catch {
    // ignore read error
  }
  return (process.env[keyName] || "").trim();
}

export function getServerApiKey(provider: ManagedProviderId): string {
  switch (provider) {
    case "gemini":
      return parseEnvFileFallback("GEMINI_API_KEY");
    case "groq":
      return parseEnvFileFallback("GROQ_API_KEY");
    case "openai":
      return parseEnvFileFallback("OPENAI_API_KEY");
  }
}

export function classifyAIError(err: unknown, providerLabel = "AI Provider"): string {
  const msg = err instanceof Error ? err.message : String(err || "Unknown error");
  const lower = msg.toLowerCase();
  if (lower.includes("api_key") || lower.includes("missing") || lower.includes("not configured")) {
    return `${providerLabel}: API key is not configured on the server.`;
  }
  if (lower.includes("401") || lower.includes("403") || lower.includes("invalid api key") || lower.includes("permission denied")) {
    return `${providerLabel}: Authentication failed — check server credentials.`;
  }
  if (lower.includes("limit: 0") || lower.includes("freetier")) {
    return `${providerLabel}: Free Tier quota is 0 for image generation (limit: 0). Enable Google AI billing for live AI images or use Upload Ref.`;
  }
  if (lower.includes("429") || lower.includes("quota") || lower.includes("rate limit") || lower.includes("resource_exhausted")) {
    return `${providerLabel}: Rate limit or quota exceeded. Please wait briefly or adjust routing.`;
  }
  if (lower.includes("404") || lower.includes("not found") || lower.includes("not supported")) {
    return `${providerLabel}: Selected model unavailable or unsupported for this operation (${msg.slice(0, 140)}).`;
  }
  if (lower.includes("503") || lower.includes("high demand") || lower.includes("unavailable")) {
    return `${providerLabel}: Service is temporarily experiencing high demand (503). Please retry or switch fallback.`;
  }
  if (lower.includes("timeout") || lower.includes("aborted") || lower.includes("econnreset")) {
    return `${providerLabel}: Request timed out. Please retry.`;
  }
  return `${providerLabel}: ${msg.slice(0, 240)}`;
}

async function retryTransient<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const retryable =
        msg.includes("429") ||
        msg.includes("503") ||
        msg.includes("timeout") ||
        msg.includes("econnreset");
      if (!retryable || attempt === maxRetries) break;
      const delayMs = 650 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

class ResilientAIProvider implements AIProvider {
  constructor(
    private readonly inner: AIProvider,
    private readonly label: string,
    private readonly fallback?: () => AIProvider | null
  ) {}

  async generateText(prompt: string, options?: TextOptions): Promise<string> {
    const run = async () => {
      try {
        return await retryTransient(() => this.inner.generateText(prompt, options), 1);
      } catch (err) {
        const fb = this.fallback?.();
        if (fb) {
          try {
            return await fb.generateText(prompt, options);
          } catch (fbErr) {
            throw new Error(classifyAIError(fbErr, `${this.label} + Fallback`));
          }
        }
        throw new Error(classifyAIError(err, this.label));
      }
    };

    // Bypass cache for live connectivity probes (`maxTokens === 256` with `Reply with exact single word`)
    if (prompt.startsWith("Reply with exact single word")) {
      return run();
    }

    const { text } = await withAICacheDedupe(
      {
        label: this.label,
        model: options?.model || "default",
        systemPrompt: options?.systemPrompt || "",
        prompt,
        responseFormat: options?.responseFormat || "text",
      },
      run
    );
    return text;
  }

  async generateImage(prompt: string, options?: ImageOptions): Promise<string> {
    try {
      return await retryTransient(() => this.inner.generateImage(prompt, options), 1);
    } catch (err) {
      const fb = this.fallback?.();
      if (fb) {
        try {
          return await fb.generateImage(prompt, options);
        } catch (fbErr) {
          throw new Error(
            `${classifyAIError(err, this.label)} Fallback failed: ${classifyAIError(fbErr, "Backup Provider")}`
          );
        }
      }
      throw new Error(classifyAIError(err, this.label));
    }
  }
}

export function createManagedProvider(
  providerId: ManagedProviderId,
  opts?: { modelId?: string; uploadDir?: string; fallback?: () => AIProvider | null }
): { provider: AIProvider; meta: { provider: ManagedProviderId; protocol: "gemini" | "openai"; modelId: string } } {
  const key = getServerApiKey(providerId);
  if (!key) {
    throw new Error(`${VERIFIED_PROVIDER_DEFAULTS[providerId].label} key is not configured on the server (.env.local).`);
  }

  if (providerId === "gemini") {
    const modelId = opts?.modelId || VERIFIED_PROVIDER_DEFAULTS.gemini.textModel;
    return {
      provider: new ResilientAIProvider(
        new GeminiProvider({ apiKey: key, model: modelId, uploadDir: opts?.uploadDir }),
        "Gemini",
        opts?.fallback
      ),
      meta: { provider: "gemini", protocol: "gemini", modelId },
    };
  }

  if (providerId === "groq") {
    const modelId = opts?.modelId || VERIFIED_PROVIDER_DEFAULTS.groq.textModel;
    return {
      provider: new ResilientAIProvider(
        new OpenAIProvider({
          apiKey: key,
          baseURL: VERIFIED_PROVIDER_DEFAULTS.groq.baseUrl,
          model: modelId,
          uploadDir: opts?.uploadDir,
        }),
        "Groq",
        opts?.fallback
      ),
      meta: { provider: "groq", protocol: "openai", modelId },
    };
  }

  const modelId = opts?.modelId || VERIFIED_PROVIDER_DEFAULTS.openai.textModel;
  return {
    provider: new ResilientAIProvider(
      new OpenAIProvider({
        apiKey: key,
        baseURL: VERIFIED_PROVIDER_DEFAULTS.openai.baseUrl,
        model: modelId,
        uploadDir: opts?.uploadDir,
      }),
      "OpenAI",
      opts?.fallback
    ),
    meta: { provider: "openai", protocol: "openai", modelId },
  };
}

/**
 * Resolve server-side AI provider according to task classification.
 * Preserves explicit preferences when configured, and falls back only across compatible server keys.
 */
export function resolveTaskProvider(
  taskType: AITaskType,
  opts?: {
    uploadDir?: string;
    preferredProvider?: ManagedProviderId;
    preferredModel?: string;
    qualityMode?: AIQualityMode;
  }
): { provider: AIProvider; meta: { provider: ManagedProviderId; protocol: "gemini" | "openai"; modelId: string } } {
  const isImageTask = taskType === "image_generation" || taskType === "reference_sheet";
  const hasGemini = Boolean(getServerApiKey("gemini"));
  const hasGroq = Boolean(getServerApiKey("groq"));
  const hasOpenAI = Boolean(getServerApiKey("openai"));
  const qualityMode = opts?.qualityMode ?? "final";

  if (isImageTask) {
    if (opts?.preferredProvider === "groq") {
      throw new Error("Groq models do not support image generation. Select Gemini or OpenAI for artwork.");
    }
    if (opts?.preferredProvider === "openai" && hasOpenAI) {
      return createManagedProvider("openai", {
        modelId: opts.preferredModel || VERIFIED_PROVIDER_DEFAULTS.openai.imageModel,
        uploadDir: opts.uploadDir,
      });
    }
    if (hasGemini) {
      return createManagedProvider("gemini", {
        modelId: opts?.preferredModel || VERIFIED_PROVIDER_DEFAULTS.gemini.imageModel,
        uploadDir: opts?.uploadDir,
        fallback: () =>
          hasOpenAI
            ? createManagedProvider("openai", {
                modelId: VERIFIED_PROVIDER_DEFAULTS.openai.imageModel,
                uploadDir: opts?.uploadDir,
              }).provider
            : null,
      });
    }
    if (hasOpenAI) {
      return createManagedProvider("openai", {
        modelId: opts?.preferredModel || VERIFIED_PROVIDER_DEFAULTS.openai.imageModel,
        uploadDir: opts?.uploadDir,
      });
    }
    throw new Error("No image generation API key (GEMINI_API_KEY or OPENAI_API_KEY) configured on server.");
  }

  if (opts?.preferredProvider) {
    return createManagedProvider(opts.preferredProvider, {
      modelId: opts.preferredModel,
      uploadDir: opts.uploadDir,
    });
  }

  const fastTasks = new Set<AITaskType>([
    "fast_parse",
    "character_extract",
    "world_build",
    "dialogue_write",
    "qc_analysis",
  ]);

  if (fastTasks.has(taskType)) {
    if (hasGroq) {
      return createManagedProvider("groq", {
        modelId:
          qualityMode === "draft"
            ? VERIFIED_PROVIDER_DEFAULTS.groq.fastModel
            : VERIFIED_PROVIDER_DEFAULTS.groq.textModel,
        fallback: () => (hasGemini ? createManagedProvider("gemini").provider : null),
      });
    }
    if (hasGemini) {
      return createManagedProvider("gemini", {
        modelId:
          qualityMode === "draft"
            ? VERIFIED_PROVIDER_DEFAULTS.gemini.textModel
            : VERIFIED_PROVIDER_DEFAULTS.gemini.proTextModel,
      });
    }
    if (hasOpenAI) {
      return createManagedProvider("openai", {
        modelId: VERIFIED_PROVIDER_DEFAULTS.openai.miniTextModel,
      });
    }
  } else {
    // Narrative expansion, creative suggestions, storybook editorial planning
    // Prefer verified active Gemini 3.5 with automatic failover to Groq on 503/429
    if (hasGemini && lastChecks.gemini?.error == null) {
      return createManagedProvider("gemini", {
        modelId:
          qualityMode === "draft"
            ? VERIFIED_PROVIDER_DEFAULTS.gemini.textModel
            : VERIFIED_PROVIDER_DEFAULTS.gemini.proTextModel,
        fallback: () => (hasGroq ? createManagedProvider("groq").provider : null),
      });
    }
    if (hasGroq) {
      return createManagedProvider("groq", {
        modelId:
          qualityMode === "draft"
            ? VERIFIED_PROVIDER_DEFAULTS.groq.fastModel
            : VERIFIED_PROVIDER_DEFAULTS.groq.textModel,
        fallback: () => (hasGemini ? createManagedProvider("gemini").provider : null),
      });
    }
    if (hasOpenAI) {
      return createManagedProvider("openai", {
        modelId: VERIFIED_PROVIDER_DEFAULTS.openai.textModel,
      });
    }
  }

  throw new Error(
    "No AI text provider configured. Add GEMINI_API_KEY, GROQ_API_KEY, or OPENAI_API_KEY to .env.local or configure a provider in Settings."
  );
}

export function getServerProviderOverview() {
  const providers: ManagedProviderId[] = ["gemini", "groq", "openai"];
  return providers.map((id) => {
    const key = getServerApiKey(id);
    const defaults = VERIFIED_PROVIDER_DEFAULTS[id];
    const last = lastChecks[id];
    return {
      provider: id,
      label: defaults.label,
      configured: Boolean(key),
      maskedHint: key ? `Server configured (•••${key.slice(-4)})` : "Not configured",
      defaultTextModel: defaults.textModel,
      defaultImageModel: "imageModel" in defaults ? defaults.imageModel : null,
      supportedTasks: [...defaults.supportedTasks],
      lastCheck: last ?? null,
    };
  });
}

export async function testServerProviderConnectivity(
  provider: ManagedProviderId,
  mode: "connection" | "text" | "image" = "connection",
  modelId?: string
): Promise<ProviderTestResult> {
  const key = getServerApiKey(provider);
  const now = new Date().toISOString();
  const baseDefaults = VERIFIED_PROVIDER_DEFAULTS[provider];
  const targetModel =
    modelId ||
    (mode === "image" && "imageModel" in baseDefaults
      ? baseDefaults.imageModel
      : baseDefaults.textModel);

  if (!key) {
    const res: ProviderTestResult = {
      provider,
      configured: false,
      connectionVerified: false,
      textVerified: false,
      imageVerified: false,
      selectedModel: targetModel,
      availableModelsSample: [],
      checkedAt: now,
      error: `${baseDefaults.label} API key is missing in server environment (.env.local).`,
    };
    lastChecks[provider] = res;
    return res;
  }

  if (mode === "image" && provider === "groq") {
    const res: ProviderTestResult = {
      provider,
      configured: true,
      connectionVerified: lastChecks[provider]?.connectionVerified ?? false,
      textVerified: lastChecks[provider]?.textVerified ?? false,
      imageVerified: false,
      selectedModel: targetModel,
      availableModelsSample: [],
      checkedAt: now,
      error: "Groq only supports text models and cannot generate images.",
    };
    lastChecks[provider] = res;
    return res;
  }

  let connOk = lastChecks[provider]?.connectionVerified ?? false;
  let textOk = lastChecks[provider]?.textVerified ?? false;
  let imageOk = lastChecks[provider]?.imageVerified ?? false;

  try {
    let sampleModels: string[] = [];
    if (provider === "gemini") {
      const r = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models?pageSize=40",
        { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(10_000) }
      );
      const j = (await r.json()) as { models?: Array<{ name: string }>; error?: { message?: string } };
      if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
      sampleModels = (j.models || []).map((m) => m.name.replace("models/", ""));
    } else if (provider === "groq") {
      const r = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10_000),
      });
      const j = (await r.json()) as { data?: Array<{ id: string }>; error?: { message?: string } };
      if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
      sampleModels = (j.data || []).map((m) => m.id);
    } else {
      const r = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10_000),
      });
      const j = (await r.json()) as { data?: Array<{ id: string }>; error?: { message?: string } };
      if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
      sampleModels = (j.data || []).map((m) => m.id);
    }
    connOk = true;

    if (mode === "text") {
      const { provider: ai } = createManagedProvider(provider, { modelId: targetModel });
      const txt = await ai.generateText("Reply with exact single word: READY", {
        temperature: 0,
        maxTokens: 256,
      });
      if (!txt.trim()) throw new Error("Provider returned empty response");
      textOk = true;
    }

    if (mode === "image") {
      const { provider: ai } = createManagedProvider(provider, {
        modelId: targetModel,
        uploadDir: path.resolve(process.env.UPLOAD_DIR || "./uploads", "_probes"),
      });
      const imgPath = await ai.generateImage("Minimalist cobalt star emblem on clean white background, crisp icon", {
        aspectRatio: "1:1",
      });
      if (!imgPath || !fs.existsSync(imgPath)) {
        throw new Error("Image file was not saved after generation");
      }
      imageOk = true;
    }

    const res: ProviderTestResult = {
      provider,
      configured: true,
      connectionVerified: connOk,
      textVerified: textOk,
      imageVerified: imageOk,
      selectedModel: targetModel,
      availableModelsSample: sampleModels.slice(0, 20),
      checkedAt: now,
    };
    lastChecks[provider] = res;
    return res;
  } catch (err) {
    const res: ProviderTestResult = {
      provider,
      configured: true,
      connectionVerified: connOk,
      textVerified: mode === "text" ? false : textOk,
      imageVerified: mode === "image" ? false : imageOk,
      selectedModel: targetModel,
      availableModelsSample: [],
      checkedAt: now,
      error: classifyAIError(err, baseDefaults.label),
    };
    lastChecks[provider] = res;
    return res;
  }
}

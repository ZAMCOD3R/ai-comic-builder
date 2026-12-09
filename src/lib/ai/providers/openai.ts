import OpenAI from "openai";
import type { AIProvider, TextOptions, ImageOptions } from "../types";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";

export class OpenAIProvider implements AIProvider {
  private client: OpenAI;
  private defaultModel: string;
  private uploadDir: string;

  constructor(params?: { apiKey?: string; baseURL?: string; model?: string; uploadDir?: string; }) {
    this.client = new OpenAI({
      apiKey: params?.apiKey || process.env.OPENAI_API_KEY,
      baseURL: params?.baseURL || process.env.OPENAI_BASE_URL,
    });
    this.defaultModel = params?.model || process.env.OPENAI_MODEL || "gpt-4o";
    this.uploadDir = params?.uploadDir || process.env.UPLOAD_DIR || "./uploads";
  }

  async generateText(prompt: string, options?: TextOptions): Promise<string> {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];
    if (options?.systemPrompt) {
      messages.push({ role: "system", content: options.systemPrompt });
    }

    if (options?.images?.length) {
      const content: OpenAI.Chat.ChatCompletionContentPart[] = [];
      for (const imgPath of options.images) {
        try {
          const resolved = path.resolve(imgPath);
          if (fs.existsSync(resolved)) {
            const data = fs.readFileSync(resolved).toString("base64");
            const ext = path.extname(resolved).toLowerCase();
            const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
            content.push({ type: "image_url", image_url: { url: `data:${mimeType};base64,${data}` } });
          }
        } catch { /* skip unreadable */ }
      }
      content.push({ type: "text", text: prompt });
      messages.push({ role: "user", content });
    } else {
      messages.push({ role: "user", content: prompt });
    }

    const response = await this.client.chat.completions.create({
      model: options?.model || this.defaultModel,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens ?? 4096,
      ...(options?.responseFormat === "json" ? { response_format: { type: "json_object" as const } } : {}),
    });
    return response.choices[0]?.message?.content || "";
  }

  async generateImage(prompt: string, options?: ImageOptions): Promise<string> {
    const model = options?.model || this.defaultModel;
    const isDallE = model.startsWith("dall-e");
    const isOfficialOpenAI =
      !this.client.baseURL || this.client.baseURL.includes("api.openai.com");

    // Official OpenAI API (`dall-e-*` and `gpt-image-*`) rejects `aspect_ratio` (400 Unknown parameter).
    // Map requested aspectRatio cleanly to supported OpenAI `size` presets.
    const ratio = options?.aspectRatio || "";
    const isPortrait = ratio === "3:4" || ratio === "9:16";
    const isSquare = ratio === "1:1";
    const openAISize = isDallE
      ? isSquare
        ? "1024x1024"
        : isPortrait
          ? "1024x1792"
          : "1792x1024"
      : isSquare
        ? "1024x1024"
        : isPortrait
          ? "1024x1536"
          : "1536x1024";

    const compatParams: Record<string, unknown> = {};
    if (isOfficialOpenAI) {
      compatParams.size = options?.size || openAISize;
      if (isDallE) {
        compatParams.quality = (options?.quality as "standard" | "hd") || "standard";
      }
    } else {
      if (options?.size) compatParams.size = options.size;
      if (options?.aspectRatio) compatParams.aspect_ratio = options.aspectRatio;
      if (!options?.size && !options?.aspectRatio) compatParams.aspect_ratio = "16:9";
    }

    let response: OpenAI.ImagesResponse;
    try {
      response = await ((this.client.images.generate as unknown) as (params: Record<string, unknown>) => Promise<OpenAI.ImagesResponse>)({
        model,
        prompt,
        ...compatParams,
        n: 1,
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err || "Image request failed");
      if (/connection error|econnrefused|fetch failed|network/i.test(rawMsg)) {
        const endpoint = this.client.baseURL || "https://api.openai.com/v1";
        throw new Error(
          `Could not reach image endpoint (${endpoint}). Check your network or clear custom image overrides in Settings → Advanced.`
        );
      }
      throw err;
    }

    const b64 = response.data?.[0]?.b64_json;
    const imageUrl = response.data?.[0]?.url;
    let buffer: Buffer;
    if (b64) {
      buffer = Buffer.from(b64, "base64");
    } else if (imageUrl) {
      const imageResponse = await fetch(imageUrl);
      if (!imageResponse.ok) {
        throw new Error(`OpenAI image download failed: HTTP ${imageResponse.status}`);
      }
      buffer = Buffer.from(await imageResponse.arrayBuffer());
    } else {
      throw new Error("No image URL or b64_json returned from OpenAI");
    }
    const filename = `${genId()}.png`;
    const dir = path.join(this.uploadDir, "frames");
    fs.mkdirSync(dir, { recursive: true });
    const filepath = path.join(dir, filename);
    fs.writeFileSync(filepath, buffer);

    return filepath;
  }
}

import type { TextOptions } from "@/lib/ai/types";
import path from "node:path";

export interface QualityResult {
  pass: boolean;
  checked: boolean;
  status: "passed" | "failed" | "could_not_run";
  score: number | null; // 0-100 when checked, null when unavailable
  issues: string[];
  error?: string;
}

const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".mkv", ".avi"]);

const QUALITY_CHECK_PROMPT = `分析此生成的视频帧的质量问题。评分 0-100。

检查项目：
1. 面部完整性（无变形、比例正确、面部特征自然）
2. 肢体完整性（手指数量正确、姿势自然、无多余肢体）
3. 视觉连贯性（无伪影、无故障、无物体穿模/融合）
4. 整体图像质量（清晰度、光照合理、无色带）

如果提供了参考帧（第二张图像），还需检查：
5. 角色与参考的一致性（相似的面部、服装、发型）

仅输出有效 JSON（不使用 markdown，不使用代码块）：
{"score": <0-100 的数字>, "issues": ["<问题描述>", ...], "pass": <布尔值>}

评分 >= 60 为通过。仅在出现严重视觉缺陷时判定不通过，如面部变形、肢体缺失/多余或严重伪影。`;

export async function checkVideoQuality(
  provider: { generateText: (prompt: string, options?: TextOptions) => Promise<string> },
  videoFrameUrl: string,
  referenceFrameUrl?: string
): Promise<QualityResult> {
  if (!videoFrameUrl) {
    return {
      pass: false,
      checked: false,
      status: "could_not_run",
      score: null,
      issues: [],
      error: "No still frame available for quality inspection",
    };
  }

  const ext = path.extname(videoFrameUrl.split("?")[0]).toLowerCase();
  if (VIDEO_EXTS.has(ext)) {
    return {
      pass: false,
      checked: false,
      status: "could_not_run",
      score: null,
      issues: [],
      error: "Quality check skipped: vision model requires an extracted image frame, not a raw video file",
    };
  }

  try {
    const images = [videoFrameUrl];
    if (referenceFrameUrl) images.push(referenceFrameUrl);

    const result = await provider.generateText(QUALITY_CHECK_PROMPT, {
      images,
    });

    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return {
        pass: false,
        checked: false,
        status: "could_not_run",
        score: null,
        issues: [],
        error: "Quality check returned non-JSON response",
      };
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      score?: unknown;
      pass?: unknown;
      issues?: unknown;
    };
    const numericScore =
      typeof parsed.score === "number" && Number.isFinite(parsed.score)
        ? Math.min(100, Math.max(0, Math.round(parsed.score)))
        : null;
    if (numericScore === null && typeof parsed.pass !== "boolean") {
      return {
        pass: false,
        checked: false,
        status: "could_not_run",
        score: null,
        issues: [],
        error: "Quality check returned incomplete payload",
      };
    }

    const pass =
      typeof parsed.pass === "boolean"
        ? parsed.pass
        : (numericScore ?? 0) >= 60;
    const issues = Array.isArray(parsed.issues)
      ? parsed.issues.map((i) => String(i)).filter(Boolean)
      : [];

    return {
      pass,
      checked: true,
      status: pass ? "passed" : "failed",
      score: numericScore,
      issues,
    };
  } catch (err) {
    return {
      pass: false,
      checked: false,
      status: "could_not_run",
      score: null,
      issues: [],
      error: err instanceof Error ? err.message : "Quality check failed",
    };
  }
}

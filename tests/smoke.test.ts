import assert from "node:assert/strict";
import test from "node:test";

// Keep these smoke tests dependency-light and safe for CI: no network or AI calls.

import { isDemoAuthEnabled, parseDemoSession, serializeDemoSession } from "../src/lib/demo-auth.ts";
import { buildLanguagePromptDirective, normalizeLanguage } from "../src/lib/language.ts";
import { maskApiKey, sanitizeAgentRow } from "../src/lib/mask-secret.ts";
import { uploadUrl } from "../src/lib/utils/upload-url.ts";

test("API credentials are masked before returning agent rows", () => {
  assert.equal(maskApiKey(""), "");
  assert.equal(maskApiKey("short-key"), "••••••••");
  assert.equal(maskApiKey("sk-example-secret-value"), "sk-e••••alue");

  const sanitized = sanitizeAgentRow({ id: "agent-1", apiKey: "sk-example-secret-value" });
  assert.deepEqual(sanitized, {
    id: "agent-1",
    apiKey: "sk-e••••alue",
    hasApiKey: true,
  });
});

test("supported language aliases normalize without changing prompt policy", () => {
  assert.equal(normalizeLanguage("hinglish"), "hi-Latn");
  assert.equal(normalizeLanguage("te"), "te");
  assert.equal(normalizeLanguage("unknown"), "en");
  assert.match(buildLanguagePromptDirective("hi-Latn"), /Latin alphabet ONLY/);
  assert.match(buildLanguagePromptDirective("te"), /Telugu/);
});

test("upload paths become stable upload API URLs on Windows and POSIX", () => {
  assert.equal(uploadUrl(String.raw`C:\project\uploads\frames\shot.png`), "/api/uploads/frames/shot.png");
  assert.equal(uploadUrl("./uploads/video/final.mp4"), "/api/uploads/video/final.mp4");
  assert.equal(uploadUrl("/api/uploads/video/final.mp4"), "/api/uploads/video/final.mp4");
});

test("demo sessions parse safely and remain disabled in production", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousDemoAuth = process.env.DEMO_AUTH_ENABLED;

  try {
    process.env.NODE_ENV = "development";
    process.env.DEMO_AUTH_ENABLED = "true";
    assert.equal(isDemoAuthEnabled(), true);

    const serialized = serializeDemoSession({
      mode: "demo",
      name: "  Creator  ",
      role: "creator",
      createdAt: "2026-12-09T00:00:00.000Z",
    });
    assert.equal(parseDemoSession(encodeURIComponent(serialized))?.name, "Creator");
    assert.equal(parseDemoSession("not-json"), null);

    process.env.NODE_ENV = "production";
    assert.equal(isDemoAuthEnabled(), false);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousDemoAuth === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = previousDemoAuth;
  }
});

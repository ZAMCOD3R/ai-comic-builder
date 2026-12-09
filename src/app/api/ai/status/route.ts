import { NextResponse } from "next/server";
import {
  getServerProviderOverview,
  testServerProviderConnectivity,
  type ManagedProviderId,
} from "@/lib/ai/orchestrator";

export async function GET() {
  const providers = getServerProviderOverview();
  const hasText = providers.some((p) => p.configured);
  const hasImage = providers.some(
    (p) => p.configured && (p.provider === "gemini" || p.provider === "openai")
  );
  return NextResponse.json({
    providers,
    capabilities: {
      text: hasText,
      image: hasImage,
    },
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    provider?: ManagedProviderId;
    mode?: "connection" | "text" | "image";
    modelId?: string;
  };

  const provider = body.provider;
  if (provider !== "gemini" && provider !== "groq" && provider !== "openai") {
    return NextResponse.json(
      { error: "provider must be one of: gemini, groq, openai" },
      { status: 400 }
    );
  }

  const mode =
    body.mode === "text" || body.mode === "image" ? body.mode : "connection";
  const result = await testServerProviderConnectivity(
    provider,
    mode,
    body.modelId
  );

  return NextResponse.json(
    { result, providers: getServerProviderOverview() },
    { status: result.error ? 200 : 200 }
  );
}

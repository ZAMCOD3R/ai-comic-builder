import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  DEMO_SESSION_COOKIE,
  isDemoAuthEnabled,
  parseDemoSession,
  serializeDemoSession,
  type DemoSession,
} from "@/lib/demo-auth";

export async function GET() {
  const cookieStore = await cookies();
  const session = parseDemoSession(cookieStore.get(DEMO_SESSION_COOKIE)?.value);
  return NextResponse.json({
    demoAuthEnabled: isDemoAuthEnabled(),
    authenticated: Boolean(session),
    session,
  });
}

export async function POST(request: Request) {
  if (!isDemoAuthEnabled()) {
    return NextResponse.json(
      {
        error:
          "Development demo login is disabled in this environment (DEMO_AUTH_ENABLED != true). Configure real authentication for production.",
      },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    mode?: "login" | "signup";
  };

  const label =
    (body.name || "").trim() ||
    (body.mode === "signup" ? "Studio Creator" : "Demo Creator");

  const session: DemoSession = {
    mode: "demo",
    name: label.slice(0, 64),
    email: (body.email || "").trim().slice(0, 120) || undefined,
    role: "creator",
    createdAt: new Date().toISOString(),
  };

  const cookieStore = await cookies();
  const existingUid = cookieStore.get("ai_comic_uid")?.value;

  const response = NextResponse.json({ ok: true, session });
  response.cookies.set(DEMO_SESSION_COOKIE, serializeDemoSession(session), {
    maxAge: 7 * 24 * 60 * 60,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: false,
  });

  // Preserve existing workspace fingerprint if present so user projects remain intact
  if (!existingUid) {
    const uid = crypto.randomUUID().replace(/-/g, "");
    response.cookies.set("ai_comic_uid", uid, {
      maxAge: 365 * 24 * 60 * 60,
      path: "/",
      sameSite: "lax",
    });
  }

  return response;
}

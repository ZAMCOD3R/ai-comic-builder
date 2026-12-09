export const DEMO_SESSION_COOKIE = "zam_demo_session";

export interface DemoSession {
  mode: "demo";
  name: string;
  email?: string;
  role: "creator";
  createdAt: string;
}

/**
 * Explicit development/demo auth gate.
 * Must be explicitly set (`DEMO_AUTH_ENABLED=true`) — disabled by default in production.
 */
export function isDemoAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.DEMO_AUTH_ENABLED === "true"
  );
}

export function hasDemoSession(request: Request): boolean {
  const cookieHeader = request.headers.get("cookie") || "";
  const raw = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${DEMO_SESSION_COOKIE}=`))
    ?.slice(DEMO_SESSION_COOKIE.length + 1);
  return Boolean(parseDemoSession(raw));
}

export function parseDemoSession(raw: string | undefined | null): DemoSession | null {
  if (!raw) return null;
  try {
    let candidate = raw;
    for (let i = 0; i < 3 && candidate.includes("%"); i++) {
      candidate = decodeURIComponent(candidate);
    }
    const parsed = JSON.parse(candidate) as Partial<DemoSession>;
    if (parsed?.mode === "demo" && typeof parsed.name === "string" && parsed.name.trim()) {
      return {
        mode: "demo",
        name: parsed.name.trim().slice(0, 64),
        email: typeof parsed.email === "string" ? parsed.email.trim().slice(0, 120) : undefined,
        role: "creator",
        createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : new Date().toISOString(),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function serializeDemoSession(session: DemoSession): string {
  return JSON.stringify(session);
}

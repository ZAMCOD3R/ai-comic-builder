import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { DEMO_SESSION_COOKIE, isDemoAuthEnabled, parseDemoSession } from "./lib/demo-auth";

const COOKIE_NAME = "ai_comic_uid";
const REMOVED_LOCALES = new Set(["zh", "ja", "ko"]);

const intlMiddleware = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const firstSegment = pathname.split("/")[1] || "";

  // Safely fall back removed locales (/zh, /ja, /ko) to /en without breaking links
  if (REMOVED_LOCALES.has(firstSegment)) {
    const rest = pathname.slice(firstSegment.length + 1) || "";
    const targetUrl = new URL(`/en${rest}${search}`, request.url);
    return NextResponse.redirect(targetUrl);
  }

  const locale = routing.locales.includes(firstSegment as (typeof routing.locales)[number])
    ? firstSegment
    : routing.defaultLocale;
  const isLoginRoute = pathname === `/${locale}/login` || pathname.startsWith(`/${locale}/login/`);
  const hasDemoSession = Boolean(
    parseDemoSession(request.cookies.get(DEMO_SESSION_COOKIE)?.value)
  );

  // Local development demo gate: redirect unauthenticated browser visits to /<locale>/login
  if (isDemoAuthEnabled() && !hasDemoSession && !isLoginRoute) {
    const loginUrl = new URL(`/${locale}/login`, request.url);
    return NextResponse.redirect(loginUrl);
  }

  const response = intlMiddleware(request);

  if (!request.cookies.get(COOKIE_NAME)) {
    const uid = crypto.randomUUID().replace(/-/g, "");
    response.cookies.set(COOKIE_NAME, uid, {
      maxAge: 365 * 24 * 60 * 60,
      path: "/",
      sameSite: "lax",
    });
  }

  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};

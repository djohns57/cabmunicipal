import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/token";

// Optimistic gate: unauthenticated page requests go to /login. Pages and
// actions still call requireUser() — this is not the only check.
export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();
  // Starting Google OAuth is a browser navigation: send the user to sign in
  // first and come back to it (it may arrive here from another hostname).
  if (request.nextUrl.pathname === "/api/auth/google/start") {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL("/login", request.url);
  if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Public: login page, health probe, cron routes (own bearer auth), static assets.
  matcher: ["/((?!login|about|privacy|api/health|api/cron|_next/static|_next/image|icon.svg|robots.txt).*)"],
};

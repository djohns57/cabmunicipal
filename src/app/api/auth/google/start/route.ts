import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { GMAIL_SCOPES, googleClient, redirectUri } from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

// Starts Google OAuth for sending mail from the owner's Gmail (gmail.send only).
export async function GET(req: NextRequest) {
  await requireUser();
  const c = googleClient();
  if (!c) return NextResponse.redirect(new URL("/settings?gmail=not-configured", req.url));
  const state = randomBytes(24).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: redirectUri(req.nextUrl.origin),
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("cmi_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth/google", maxAge: 600 });
  return res;
}

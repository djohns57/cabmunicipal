import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { googleClient, oauthOrigin, PURPOSE, redirectUri, type OAuthPurpose } from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

// Starts Google OAuth: purpose=send (owner's Gmail, gmail.send only) or
// purpose=notices (a dedicated inbox for official subscriptions, gmail.readonly).
export async function GET(req: NextRequest) {
  // Start on the OAuth hostname, so the state cookie and the session live on the
  // same host that Google redirects back to.
  const origin = oauthOrigin(req.nextUrl.origin);
  if (origin !== req.nextUrl.origin) {
    return NextResponse.redirect(new URL(`${req.nextUrl.pathname}${req.nextUrl.search}`, origin));
  }
  await requireUser();
  const c = googleClient();
  if (!c) return NextResponse.redirect(new URL("/settings?gmail=not-configured", req.url));
  const purpose: OAuthPurpose = req.nextUrl.searchParams.get("purpose") === "notices" ? "notices" : "send";
  const state = `${purpose}.${randomBytes(24).toString("base64url")}`;
  // Reconnecting the notices inbox: pre-select the account it was connected with,
  // so Google doesn't default to the owner's main account.
  const hint = purpose === "notices"
    ? (await db.oAuthCredential.findUnique({ where: { provider: "google-notices" }, select: { accountEmail: true } }))?.accountEmail
    : null;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: redirectUri(req.nextUrl.origin),
    response_type: "code",
    scope: PURPOSE[purpose].scopes.join(" "),
    access_type: "offline",
    // The notices inbox is a different account: always show the account chooser.
    prompt: purpose === "notices" ? "consent select_account" : "consent",
    include_granted_scopes: "false",
    state,
    ...(hint ? { login_hint: hint } : {}),
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("cmi_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth/google", maxAge: 600 });
  return res;
}

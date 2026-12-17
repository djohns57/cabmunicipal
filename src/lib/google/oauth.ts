import "server-only";
import { db } from "@/lib/db";
import { seal, unseal } from "@/lib/crypto/seal";
import { oauthOrigin } from "@/lib/google/origin";

export { oauthOrigin };

export const GMAIL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send"];
export const GMAIL_PROVIDER = "google-gmail";
// Separate, dedicated inbox that receives official email subscriptions (owner's
// choice 2026-12-17). Read-only, and never the same account as the sending one.
export const NOTICES_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.readonly"];
export const NOTICES_PROVIDER = "google-notices";

export type OAuthPurpose = "send" | "notices";
export const PURPOSE = {
  send: { provider: GMAIL_PROVIDER, scopes: GMAIL_SCOPES, required: "gmail.send" },
  notices: { provider: NOTICES_PROVIDER, scopes: NOTICES_SCOPES, required: "gmail.readonly" },
} as const;

export function googleClient() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

export function redirectUri(requestOrigin: string) {
  return `${oauthOrigin(requestOrigin)}/api/auth/google/callback`;
}

export async function exchangeCode(code: string, origin: string, purpose: OAuthPurpose = "send") {
  const p = PURPOSE[purpose];
  const c = googleClient();
  if (!c) throw new Error("Google OAuth client not configured");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri(origin), grant_type: "authorization_code" }),
  });
  const body = (await res.json()) as { access_token?: string; refresh_token?: string; scope?: string; error_description?: string; error?: string };
  if (!res.ok || !body.access_token) throw new Error(`Token exchange failed: ${body.error_description ?? body.error ?? res.status}`);
  if (!body.refresh_token) throw new Error("Google returned no refresh token; remove the app's access in your Google account and connect again.");
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${body.access_token}` } });
  const { email } = (await info.json()) as { email?: string };
  if (!email) throw new Error("Could not read the Google account email");
  if (!body.scope?.includes(p.required)) throw new Error(`Permission ${p.required} was not granted`);
  if (purpose === "notices") {
    const sender = await gmailCredential();
    if (sender && sender.accountEmail.toLowerCase() === email.toLowerCase()) {
      throw new Error("The notices inbox must be a separate Google account from the one that sends briefings.");
    }
  }
  await db.oAuthCredential.upsert({
    where: { provider: p.provider },
    update: { accountEmail: email, scopes: body.scope, encryptedRefreshToken: seal(body.refresh_token), grantedAt: new Date(), revokedAt: null, lastError: null },
    create: { provider: p.provider, accountEmail: email, scopes: body.scope, encryptedRefreshToken: seal(body.refresh_token) },
  });
  return email;
}

export async function gmailCredential() {
  return db.oAuthCredential.findUnique({ where: { provider: GMAIL_PROVIDER } });
}

export async function noticesCredential() {
  return db.oAuthCredential.findUnique({ where: { provider: NOTICES_PROVIDER } });
}

export async function accessToken(provider: string = GMAIL_PROVIDER): Promise<string> {
  const c = googleClient();
  const cred = await db.oAuthCredential.findUnique({ where: { provider } });
  const label = provider === NOTICES_PROVIDER ? "Notices inbox" : "Gmail";
  if (!c || !cred) throw new Error(`${label} is not connected`);
  if (cred.revokedAt) throw new Error(`${label} permission has expired or was revoked; reconnect it in Settings`);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: unseal(cred.encryptedRefreshToken), grant_type: "refresh_token" }),
  });
  const body = (await res.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!res.ok || !body.access_token) {
    const reason = `${body.error ?? res.status}: ${body.error_description ?? ""}`.trim();
    if (body.error === "invalid_grant") {
      // Expired (Testing-status apps: 7 days) or revoked. Stop trying until reconnected.
      await db.oAuthCredential.update({ where: { id: cred.id }, data: { revokedAt: new Date(), lastError: reason } });
      throw new Error(`${label} permission has expired or was revoked; reconnect it in Settings`);
    }
    await db.oAuthCredential.update({ where: { id: cred.id }, data: { lastError: reason } });
    throw new Error(`${label} token refresh failed (${reason})`);
  }
  return body.access_token;
}

/** Google expires grants for apps in Testing status after 7 days. */
export { TESTING_GRANT_DAYS, appPublishedAt, grantExpiry } from "./grant";

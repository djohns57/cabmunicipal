import "server-only";
import { db } from "@/lib/db";
import { seal, unseal } from "@/lib/crypto/seal";

export const GMAIL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send"];
export const GMAIL_PROVIDER = "google-gmail";

export function googleClient() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

export function redirectUri(origin: string) {
  return `${origin}/api/auth/google/callback`;
}

export async function exchangeCode(code: string, origin: string) {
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
  if (!body.scope?.includes("gmail.send")) throw new Error("Gmail send permission was not granted");
  await db.oAuthCredential.upsert({
    where: { provider: GMAIL_PROVIDER },
    update: { accountEmail: email, scopes: body.scope, encryptedRefreshToken: seal(body.refresh_token) },
    create: { provider: GMAIL_PROVIDER, accountEmail: email, scopes: body.scope, encryptedRefreshToken: seal(body.refresh_token) },
  });
  return email;
}

export async function gmailCredential() {
  return db.oAuthCredential.findUnique({ where: { provider: GMAIL_PROVIDER } });
}

export async function accessToken(): Promise<string> {
  const c = googleClient();
  const cred = await gmailCredential();
  if (!c || !cred) throw new Error("Gmail is not connected");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: unseal(cred.encryptedRefreshToken), grant_type: "refresh_token" }),
  });
  const body = (await res.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!res.ok || !body.access_token) throw new Error(`Gmail token refresh failed: ${body.error_description ?? body.error ?? res.status} (reconnect Gmail in Settings)`);
  return body.access_token;
}

// Email provider abstraction. Gmail (OAuth, the owner's own account) is used
// when connected; Resend is kept as an alternative behind the same interface.
import "server-only";
import { buildMime } from "@/lib/google/mime";
import { accessToken, gmailCredential, googleClient } from "@/lib/google/oauth";

export type OutgoingEmail = { to: string; from: string; subject: string; html: string; text: string; idempotencyKey: string };
export interface EmailProvider {
  name: string;
  /** True when the provider itself rejects repeats of the same idempotency key. */
  dedupesByKey: boolean;
  send(msg: OutgoingEmail): Promise<{ id: string }>;
}

class GmailProvider implements EmailProvider {
  name = "gmail";
  dedupesByKey = false;
  async send(msg: OutgoingEmail) {
    const raw = Buffer.from(buildMime({ ...msg, messageId: msg.idempotencyKey })).toString("base64url");
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok || !body.id) throw new Error(`Gmail ${res.status}: ${body.error?.message ?? "no id returned"}`);
    return { id: body.id };
  }
}

class ResendProvider implements EmailProvider {
  name = "resend";
  dedupesByKey = true;
  constructor(private apiKey: string) {}
  async send(msg: OutgoingEmail) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json", "idempotency-key": msg.idempotencyKey },
      body: JSON.stringify({ from: msg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? "no id returned"}`);
    return { id: body.id };
  }
}

export type EmailConfig = { provider: EmailProvider; from: string; to: string };

/** Null when email is not configured; callers record that instead of pretending to send. */
export async function emailConfig(): Promise<EmailConfig | null> {
  const to = process.env.BRIEFING_TO || process.env.ADMIN_EMAIL;
  if (!to) return null;
  if (googleClient()) {
    const cred = await gmailCredential();
    if (cred && !cred.revokedAt) return { provider: new GmailProvider(), from: `Cabarrus Municipal Intelligence <${cred.accountEmail}>`, to };
  }
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    return { provider: new ResendProvider(process.env.RESEND_API_KEY), from: process.env.EMAIL_FROM, to };
  }
  return null;
}

// Email provider abstraction. Resend first; Gmail OAuth can implement the same interface later.
import "server-only";

export type OutgoingEmail = { to: string; from: string; subject: string; html: string; text: string; idempotencyKey: string };
export interface EmailProvider {
  name: string;
  send(msg: OutgoingEmail): Promise<{ id: string }>;
}

class ResendProvider implements EmailProvider {
  name = "resend";
  constructor(private apiKey: string) {}
  async send(msg: OutgoingEmail) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
        // Resend drops a repeat of the same key, so a retried job cannot double-send.
        "idempotency-key": msg.idempotencyKey,
      },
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
export function emailConfig(): EmailConfig | null {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const to = process.env.BRIEFING_TO || process.env.ADMIN_EMAIL;
  if (!key || !from || !to) return null;
  return { provider: new ResendProvider(key), from, to };
}

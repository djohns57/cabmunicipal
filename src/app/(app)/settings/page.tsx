import { headers } from "next/headers";
import { PageHeader, Panel, StatusDot } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { SubmitButton } from "@/components/submit-button";
import { gmailCredential, googleClient, grantExpiry, redirectUri } from "@/lib/google/oauth";
import { formatEastern } from "@/lib/time/eastern";
import { sendTestBriefing } from "./actions";

export const metadata = { title: "Settings" };

// Reports whether each integration is configured — never the values.
function configStatus() {
  const has = (k: string) => Boolean(process.env[k]);
  return [
    { name: "Database (Neon)", ok: has("DATABASE_URL"), phase: 1 },
    { name: "Session signing key", ok: has("SESSION_SECRET"), phase: 1 },
    { name: "Admin sign-in", ok: has("ADMIN_EMAIL") && (has("ADMIN_PASSWORD_HASH") || has("ADMIN_PASSWORD")), phase: 1 },
    { name: "Cron authentication", ok: has("CRON_SECRET"), phase: 1 },
    { name: "Document storage (Vercel Blob)", ok: has("BLOB_STORE_ID") || has("BLOB_READ_WRITE_TOKEN"), phase: 2 },
    { name: "AI model via Vercel AI Gateway", ok: process.env.VERCEL === "1" || has("AI_GATEWAY_API_KEY"), phase: 3 },
    { name: "Google OAuth client (Gmail sending)", ok: has("GOOGLE_CLIENT_ID") && has("GOOGLE_CLIENT_SECRET"), phase: 5 },
  ];
}

const MESSAGES: Record<string, string> = {
  connected: "Gmail connected.",
  denied: "Gmail access was not granted.",
  "bad-state": "The sign-in link expired. Try Connect Gmail again.",
  error: "Connecting Gmail failed; see the audit log.",
  "not-configured": "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel first.",
  sent: "Test briefing sent. Check your inbox.",
  limited: "Test sends are limited to 3 every 10 minutes.",
  failed: "The test send failed; see Daily Briefings for the error.",
  invalid: "The test briefing failed validation, so it was not sent.",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string; test?: string }> }) {
  const session = await requireUser();
  const sp = await searchParams;
  const notice = MESSAGES[sp.gmail ?? sp.test ?? ""];
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const [client, gmail] = [googleClient(), await gmailCredential()];
  const lastTest = await db.notification.findFirst({ where: { idempotencyKey: { startsWith: "test-briefing:" } }, orderBy: { createdAt: "desc" } });
  const user = await db.user.findUnique({ where: { id: session.sub } });
  const env = process.env.VERCEL_ENV ?? "local";

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Configuration" title="Settings" />
      {notice ? <p className="rounded bg-paper px-3 py-2 text-sm text-ink-950">{notice}</p> : null}
      <Panel title="Email delivery (Gmail)">
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2">
            <StatusDot tone={gmail ? (gmail.revokedAt ? "bad" : "good") : "idle"} />
            {gmail ? (
              gmail.revokedAt ? (
                <>Permission for <strong>{gmail.accountEmail}</strong> expired or was revoked {formatEastern(gmail.revokedAt)}. Click Reconnect Gmail.</>
              ) : (
                <>Sending from <strong>{gmail.accountEmail}</strong> (permission: send only)</>
              )
            ) : client ? "Not connected yet." : "Needs a Google OAuth client first."}
          </p>
          {gmail && !gmail.revokedAt ? (
            <p className="text-xs text-ink-700">
              Granted {formatEastern(gmail.grantedAt)}.{" "}
              {(() => {
                const expiry = grantExpiry(gmail);
                return expiry ? (
                  <>
                    This permission was granted while the Google app was in Testing status, so Google ends it around{" "}
                    <strong>{formatEastern(expiry)}</strong>. The app is now published: click Reconnect Gmail once and the new permission will not expire.
                  </>
                ) : (
                  <>The Google app is published, so this permission has no scheduled expiry. It ends only if you revoke it in your Google account.</>
                );
              })()}
            </p>
          ) : null}
          {lastTest ? (
            <p className="text-xs text-ink-400">
              Last test send: {formatEastern(lastTest.createdAt)}, {lastTest.status.toLowerCase()}
              {lastTest.lastError ? ` (${lastTest.lastError})` : ""}
            </p>
          ) : null}
          <p className="text-xs text-ink-400">
            Authorized redirect URI for the Google OAuth client: <code className="select-all rounded bg-paper px-1">{redirectUri(origin)}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            {client ? <a href="/api/auth/google/start" className="rounded bg-ink-950 px-3 py-1.5 text-white">{gmail ? "Reconnect Gmail" : "Connect Gmail"}</a> : null}
            {gmail && !gmail.revokedAt ? (
              <form action={sendTestBriefing}>
                <SubmitButton pendingText="Sending…" className="rounded border border-ink-950 px-3 py-1.5 text-ink-950">Send test briefing</SubmitButton>
              </form>
            ) : null}
          </div>
        </div>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Account">
          <dl className="grid grid-cols-3 gap-y-2 text-sm">
            <dt className="text-ink-400">Email</dt>
            <dd className="col-span-2">{user?.email}</dd>
            <dt className="text-ink-400">Time zone</dt>
            <dd className="col-span-2">{user?.timezone}</dd>
            <dt className="text-ink-400">Daily briefing</dt>
            <dd className="col-span-2">8:00 AM Eastern</dd>
            <dt className="text-ink-400">Environment</dt>
            <dd className="col-span-2 capitalize">{env}</dd>
          </dl>
        </Panel>
        <Panel title="Integrations">
          <ul className="space-y-2 text-sm">
            {configStatus().map((c) => (
              <li key={c.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <StatusDot tone={c.ok ? "good" : "idle"} /> {c.name}
                </span>
                <span className="text-xs text-ink-400">{c.ok ? "configured" : `needed in Phase ${c.phase}`}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

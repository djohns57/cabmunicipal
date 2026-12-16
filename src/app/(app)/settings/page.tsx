import { PageHeader, Panel, StatusDot } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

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
    { name: "Email delivery (Resend)", ok: has("RESEND_API_KEY") && has("EMAIL_FROM"), phase: 5 },
  ];
}

export default async function SettingsPage() {
  const session = await requireUser();
  const user = await db.user.findUnique({ where: { id: session.sub } });
  const env = process.env.VERCEL_ENV ?? "local";

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Configuration" title="Settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Account">
          <dl className="grid grid-cols-3 gap-y-2 text-sm">
            <dt className="text-ink-400">Email</dt>
            <dd className="col-span-2">{user?.email}</dd>
            <dt className="text-ink-400">Time zone</dt>
            <dd className="col-span-2">{user?.timezone}</dd>
            <dt className="text-ink-400">Daily briefing</dt>
            <dd className="col-span-2">8:00 AM Eastern (active from Phase 5)</dd>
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

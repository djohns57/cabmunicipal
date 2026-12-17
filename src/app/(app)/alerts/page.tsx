import Link from "next/link";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { emailConfig } from "@/lib/email/provider";
import { NAV } from "@/lib/nav";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: NAV.find((n) => n.href === "/alerts")!.label };

const STATUS: Record<string, string> = {
  PENDING_VALIDATION: "awaiting validation",
  VALIDATED: "validated, not sent",
  SENT: "emailed",
  SUPPRESSED_DUPLICATE: "suppressed (duplicate)",
  FAILED: "held back (failed validation)",
};

export default async function AlertsPage() {
  await requireUser();
  const [alerts, ops, email] = await Promise.all([
    db.alert.findMany({
      where: { isTest: false },
      orderBy: { detectedAt: "desc" },
      take: 100,
      include: {
        intelligenceItem: { select: { id: true, headline: true } },
        notifications: { select: { status: true, sentAt: true, lastError: true }, take: 1, orderBy: { createdAt: "desc" } },
      },
    }),
    db.notification.findMany({
      where: { idempotencyKey: { startsWith: "ops:" } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { idempotencyKey: true, status: true, createdAt: true, sentAt: true, lastError: true },
    }),
    emailConfig(),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Event-driven email"
        title="Alerts"
        description="Critical developments are emailed as soon as they are analyzed, separately from the 8:00 AM briefing."
      />
      {!email ? (
        <p className="rounded bg-unverified-bg px-3 py-2 text-sm text-unverified">Email delivery is not configured, so alerts are validated here but not sent. Connect Gmail in Settings.</p>
      ) : null}
      <Panel title="How alerts work">
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-700">
          <li>Checked after every analysis run (every 15 minutes) for items the analysis rated <strong>critical</strong> in the last 48 hours.</li>
          <li>An alert is sent only if the item&apos;s supporting quote was found word for word in the official source. Otherwise it is held back and listed here.</li>
          <li>Each item is emailed at most once, and an alert with the same headline as one sent in the last 24 hours is suppressed.</li>
          <li>Separately, the system emails you at most once a day if monitoring stalls, the briefing is not sent, or jobs keep failing (listed under System alerts).</li>
        </ul>
      </Panel>
      <Panel title="Critical alerts">
        {alerts.length === 0 ? (
          <EmptyState title="No critical alerts yet">No analyzed item has been rated critical so far. Nothing is shown here unless an official source triggers it.</EmptyState>
        ) : (
          <ul className="divide-y divide-rule text-sm">
            {alerts.map((a) => (
              <li key={a.id} className="space-y-1 py-3">
                <Link href="/feed?priority=CRITICAL" className="font-medium hover:underline">{a.intelligenceItem.headline}</Link>
                <p className="text-xs text-ink-400">
                  Detected {formatEastern(a.detectedAt)} · {STATUS[a.status] ?? a.status.toLowerCase()}
                  {a.notifications[0]?.sentAt ? ` · sent ${formatEastern(a.notifications[0].sentAt)}` : ""}
                  {a.validationNotes ? ` · ${a.validationNotes}` : ""}
                  {a.notifications[0]?.lastError ? ` · ${a.notifications[0].lastError}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="System alerts">
        {ops.length === 0 ? (
          <EmptyState title="No system alerts">Monitoring, briefing delivery and job retries have not needed attention.</EmptyState>
        ) : (
          <ul className="divide-y divide-rule text-sm">
            {ops.map((n) => {
              const [, date, key] = n.idempotencyKey.split(":");
              return (
                <li key={n.idempotencyKey} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{key?.replace(/-/g, " ") ?? n.idempotencyKey} · {date}</span>
                  <span className="text-xs text-ink-400">
                    {n.status.toLowerCase()}
                    {n.sentAt ? ` ${formatEastern(n.sentAt)}` : ` ${formatEastern(n.createdAt)}`}
                    {n.lastError ? ` · ${n.lastError}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

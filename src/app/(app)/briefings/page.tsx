import Link from "next/link";
import { label } from "@/components/source-status";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { emailConfig } from "@/lib/email/provider";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: "Daily Briefings" };

export default async function BriefingsPage() {
  await requireUser();
  const briefings = await db.briefing.findMany({
    where: { isTest: false },
    orderBy: { briefingDate: "desc" },
    take: 60,
    include: { _count: { select: { items: true } }, notifications: { select: { status: true, sentAt: true, lastError: true } } },
  });
  const email = Boolean(await emailConfig());
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="8:00 AM Eastern"
        title="Daily Briefings"
        description="Each morning's briefing is built from items collected since the last one, validated, and only then emailed."
      />
      {!email ? (
        <p className="rounded bg-unverified-bg px-3 py-2 text-sm text-unverified">Email delivery is not configured yet, so briefings are built and validated here but not sent.</p>
      ) : null}
      {briefings.length === 0 ? (
        <EmptyState title="No briefings yet">The first one is built at the next 8:00 AM Eastern run.</EmptyState>
      ) : (
        <ul className="divide-y divide-rule rounded-xl border border-rule bg-white">
          {briefings.map((b) => (
            <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
              <Link href={`/briefings/${b.briefingDate}`} className="font-medium hover:underline">{b.subject ?? b.briefingDate}</Link>
              <span className="text-xs text-ink-400">
                {b._count.items} items · <span className="capitalize">{label(b.status)}</span>
                {b.sentAt ? ` · sent ${formatEastern(b.sentAt)}` : ""}
                {b.notifications[0]?.lastError ? ` · ${b.notifications[0].lastError}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

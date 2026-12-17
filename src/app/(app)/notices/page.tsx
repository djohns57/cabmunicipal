import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: "Public Notices" };

export default async function NoticesPage() {
  await requireUser();
  const docs = await db.document.findMany({
    where: { isTest: false, duplicateOfId: null, kind: { in: ["PUBLIC_NOTICE", "PRESS_RELEASE", "EMERGENCY_ALERT"] } },
    orderBy: [{ firstSeenAt: "desc" }],
    take: 100,
    include: { source: { select: { name: true } }, latestVersion: { select: { extractedText: true, extractionStatus: true, extractionError: true } } },
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Official documents"
        title="Public Notices"
        description="Notices and announcements collected from official sources, newest first. These are source documents as published; AI analysis and priority are on the Intelligence Feed."
      />
      {docs.length === 0 ? (
        <EmptyState title="No notices collected yet">The monitor runs every 15 minutes; see Sources for each source&apos;s health.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {docs.map((d) => (
            <li key={d.id} className="rounded-xl border border-rule bg-white px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/documents/${d.id}`} className="font-medium text-ink-950 hover:underline">{d.title}</Link>
                <span className="text-xs text-ink-400">{d.source.name} · first seen {formatEastern(d.firstSeenAt)}</span>
              </div>
              <p className="mt-2 line-clamp-3 text-sm text-ink-700">
                {d.latestVersion?.extractedText?.slice(0, 400) ?? `No text extracted: ${d.latestVersion?.extractionError ?? "pending"}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

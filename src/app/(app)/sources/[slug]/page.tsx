import Link from "next/link";
import { notFound } from "next/navigation";
import { label, MonitoringBadge, outcomeLabel } from "@/components/source-status";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";

export default async function SourceDetail({ params }: { params: Promise<{ slug: string }> }) {
  await requireUser();
  const { slug } = await params;
  const source = await db.source.findUnique({
    where: { slug },
    include: {
      organization: true,
      checks: { orderBy: { startedAt: "desc" }, take: 25 },
      documents: { where: { isTest: false }, orderBy: [{ firstSeenAt: "desc" }], take: 50, include: { latestVersion: { select: { extractionStatus: true } } } },
    },
  });
  if (!source) notFound();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={source.organization.name}
        title={source.name}
        description={source.url}
        actions={<MonitoringBadge status={source.monitoringStatus} active={source.active} />}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Access">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-ink-400">Method / adapter</dt><dd className="capitalize">{label(source.retrievalMethod)} · {source.adapterKey ?? "none"}</dd></div>
            <div><dt className="text-xs text-ink-400">Checked every</dt><dd>{source.checkIntervalMinutes} minutes</dd></div>
            <div><dt className="text-xs text-ink-400">Last success</dt><dd>{source.lastSuccessAt ? formatEastern(source.lastSuccessAt) : "Never"}</dd></div>
            <div><dt className="text-xs text-ink-400">Consecutive failures</dt><dd>{source.consecutiveFailures}</dd></div>
            <div>
              <dt className="text-xs text-ink-400">Access notes{source.accessVerifiedAt ? ` (verified ${source.accessVerifiedAt.toISOString().slice(0, 10)})` : ""}</dt>
              <dd className="text-ink-700">{source.accessNotes ?? "—"}</dd>
            </div>
          </dl>
        </Panel>
        <div className="lg:col-span-2">
          <Panel title="Recent checks">
            {source.checks.length === 0 ? (
              <EmptyState title="No checks recorded yet" />
            ) : (
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs text-ink-400">
                  <tr><th className="pb-2">Started</th><th className="pb-2">Outcome</th><th className="pb-2">HTTP</th><th className="pb-2">Items</th><th className="pb-2">New</th><th className="pb-2">Changed</th></tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {source.checks.map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="py-2 pr-3 text-xs">{formatEastern(c.startedAt)}</td>
                      <td className="py-2 pr-3">
                        {outcomeLabel(c.outcome)}
                        {c.errorMessage ? <span className="block text-xs text-ink-400">{c.errorMessage}</span> : null}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{c.httpStatus ?? "—"}</td>
                      <td className="py-2 pr-3 tabular-nums">{c.itemsFound}</td>
                      <td className="py-2 pr-3 tabular-nums">{c.newDocuments}</td>
                      <td className="py-2 tabular-nums">{c.changedDocuments}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </div>
      <Panel title="Documents collected">
        {source.documents.length === 0 ? (
          <EmptyState title="No documents collected from this source yet" />
        ) : (
          <ul className="divide-y divide-rule text-sm">
            {source.documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <Link href={`/documents/${d.id}`} className="font-medium hover:underline">{d.title}</Link>
                <span className="text-xs text-ink-400">
                  {label(d.kind)} · first seen {formatEastern(d.firstSeenAt)} · text {label(d.latestVersion?.extractionStatus ?? "PENDING")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

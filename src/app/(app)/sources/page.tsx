import Link from "next/link";
import { label, MonitoringBadge, outcomeLabel } from "@/components/source-status";
import { PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: "Sources" };

export default async function SourcesPage() {
  await requireUser();
  const sources = await db.source.findMany({
    include: {
      organization: true,
      areas: { include: { area: true } },
      checks: { orderBy: { startedAt: "desc" }, take: 1 },
      _count: { select: { documents: { where: { isTest: false } } } },
    },
    orderBy: [{ organization: { name: "asc" } }, { name: "asc" }],
  });
  const count = (s: string) => sources.filter((x) => x.active && x.monitoringStatus === s).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Source registry"
        title="Sources"
        description="Every source the platform is configured to watch. A source counts as monitored only after its adapter has recorded a successful check; blocked sources are shown as failing, with the reason."
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Monitored" value={count("MONITORED")} tone="good" />
        <Stat label="Degraded" value={count("DEGRADED")} tone={count("DEGRADED") ? "warn" : "default"} />
        <Stat label="Failing or blocked" value={count("FAILING")} tone={count("FAILING") ? "bad" : "default"} />
        <Stat label="Not yet checked" value={count("NOT_IMPLEMENTED")} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-rule bg-white">
        <table className="min-w-full text-sm">
          <thead className="border-b border-rule bg-paper/60 text-left text-xs uppercase tracking-wider text-ink-400">
            <tr>
              <th className="px-4 py-3 font-semibold">Source</th>
              <th className="px-4 py-3 font-semibold">Method</th>
              <th className="px-4 py-3 font-semibold">Every</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Last check</th>
              <th className="px-4 py-3 font-semibold">Last success</th>
              <th className="px-4 py-3 font-semibold">Documents</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {sources.map((s) => {
              const last = s.checks[0];
              return (
                <tr key={s.id} className={s.active ? "" : "opacity-50"}>
                  <td className="px-4 py-3">
                    <Link href={`/sources/${s.slug}`} className="font-medium hover:underline">
                      {s.name}
                    </Link>
                    <p className="text-xs text-ink-400">
                      {s.organization.name} · {label(s.category)} · {s.areas.map((a) => a.area.name).join(", ")}
                    </p>
                  </td>
                  <td className="px-4 py-3 capitalize">{label(s.retrievalMethod)}</td>
                  <td className="px-4 py-3 tabular-nums">{s.checkIntervalMinutes >= 60 ? `${s.checkIntervalMinutes / 60}h` : `${s.checkIntervalMinutes}m`}</td>
                  <td className="px-4 py-3">
                    <MonitoringBadge status={s.monitoringStatus} active={s.active} />
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-700">
                    {last ? (
                      <>
                        {formatEastern(last.startedAt)}
                        <span className="block text-ink-400">{outcomeLabel(last.outcome)}</span>
                      </>
                    ) : (
                      "Never"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-700">{s.lastSuccessAt ? formatEastern(s.lastSuccessAt) : "—"}</td>
                  <td className="px-4 py-3 tabular-nums">{s._count.documents}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {sources.length === 0 ? <p className="p-6 text-sm text-ink-400">No sources registered.</p> : null}
      </div>
    </div>
  );
}

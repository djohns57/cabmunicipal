import { PageHeader, StatusDot } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: "Sources" };

const TONE = { MONITORED: "good", DEGRADED: "warn", FAILING: "bad", NOT_IMPLEMENTED: "idle", DISABLED: "idle" } as const;

function label(v: string) {
  return v.replaceAll("_", " ").toLowerCase();
}

export default async function SourcesPage() {
  await requireUser();
  const sources = await db.source.findMany({
    include: { organization: true, areas: { include: { area: true } } },
    orderBy: [{ organization: { name: "asc" } }, { name: "asc" }],
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Source registry"
        title="Sources"
        description="Every source the platform is configured to watch. A source counts as monitored only after its adapter has recorded a successful check."
      />
      <div className="overflow-x-auto rounded-xl border border-rule bg-white">
        <table className="min-w-full text-sm">
          <thead className="border-b border-rule bg-paper/60 text-left text-xs uppercase tracking-wider text-ink-400">
            <tr>
              <th className="px-4 py-3 font-semibold">Source</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Method</th>
              <th className="px-4 py-3 font-semibold">Every</th>
              <th className="px-4 py-3 font-semibold">Reliability</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Last success</th>
              <th className="px-4 py-3 font-semibold">Last change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {sources.map((s) => (
              <tr key={s.id} className={s.active ? "" : "opacity-50"}>
                <td className="px-4 py-3">
                  <a href={s.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                    {s.name}
                  </a>
                  <p className="text-xs text-ink-400">
                    {s.organization.name} · {s.areas.map((a) => a.area.name).join(", ")}
                  </p>
                </td>
                <td className="px-4 py-3 capitalize">{label(s.category)}</td>
                <td className="px-4 py-3 capitalize">{label(s.retrievalMethod)}</td>
                <td className="px-4 py-3 tabular-nums">{s.checkIntervalMinutes >= 60 ? `${s.checkIntervalMinutes / 60}h` : `${s.checkIntervalMinutes}m`}</td>
                <td className="px-4 py-3 capitalize">{label(s.reliability)}</td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2 capitalize">
                    <StatusDot tone={TONE[s.monitoringStatus]} /> {s.active ? label(s.monitoringStatus) : "inactive"}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-ink-700">{s.lastSuccessAt ? formatEastern(s.lastSuccessAt) : "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-700">{s.lastChangeAt ? formatEastern(s.lastChangeAt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sources.length === 0 ? <p className="p-6 text-sm text-ink-400">No sources registered.</p> : null}
      </div>
    </div>
  );
}

import Link from "next/link";
import { EmptyState, EvidenceBadge, EvidenceLegend, PageHeader, Panel, Stat, StatusDot } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getOverview } from "@/lib/queries/overview";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  await requireUser();
  const o = await getOverview();
  const monitored = o.sources.statusCounts.MONITORED ?? 0;
  const failing = (o.sources.statusCounts.FAILING ?? 0) + (o.sources.statusCounts.DEGRADED ?? 0);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={formatEastern(new Date(), { dateStyle: "full", timeStyle: undefined })}
        title="Overview"
        description="Government activity affecting Harrisburg and Cabarrus County. Every item links to its official source."
        actions={<EvidenceLegend />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Sources monitored"
          value={`${monitored} / ${o.sources.totalActive}`}
          note={monitored === 0 ? "No source has a successful check yet" : failing ? `${failing} need attention` : "All reporting"}
          tone={failing ? "warn" : monitored ? "good" : "default"}
        />
        <Stat
          label="Last monitoring cycle"
          value={o.lastMonitorJob?.finishedAt ? formatEastern(o.lastMonitorJob.finishedAt, { dateStyle: "short" }) : "None yet"}
          note={o.lastMonitorJob ? o.lastMonitorJob.status.toLowerCase() : "No run recorded"}
        />
        <Stat
          label="Last briefing"
          value={o.lastBriefing ? o.lastBriefing.briefingDate : "None yet"}
          note={o.lastBriefing ? o.lastBriefing.status.toLowerCase().replace("_", " ") : "Daily at 8:00 AM ET"}
        />
        <Stat label="Failed jobs (7 days)" value={o.failedJobs} tone={o.failedJobs ? "bad" : "default"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Critical & high priority · last 7 days">
            {o.priorityItems.length === 0 ? (
              <EmptyState title="No critical or high-priority developments recorded">
                Nothing is shown until monitored sources produce verified intelligence.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-rule">
                {o.priorityItems.map((i) => (
                  <li key={i.id} className="py-3">
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-bold uppercase ${i.priority === "CRITICAL" ? "text-critical" : "text-high"}`}>{i.priority}</span>
                      <EvidenceBadge kind={i.evidenceType} />
                    </div>
                    <p className="mt-1 font-medium">{i.headline}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Latest intelligence" aside={<Link href="/feed" className="text-xs text-ink-400 hover:text-ink-950">Feed →</Link>}>
            {o.latestItems.length === 0 ? (
              <EmptyState title="No intelligence items yet">Items appear when a monitored source publishes something relevant and it has been analyzed.</EmptyState>
            ) : (
              <ul className="divide-y divide-rule">
                {o.latestItems.map((i) => (
                  <li key={i.id} className="py-3">
                    <div className="flex items-center gap-2 text-xs text-ink-400">
                      <EvidenceBadge kind={i.evidenceType} />
                      <span>{i.organization?.name}</span>
                    </div>
                    <p className="mt-1 font-medium">{i.headline}</p>
                    <p className="mt-1 text-sm text-ink-700">{i.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Active issues" aside={<span className="font-serif text-lg">{o.activeIssues}</span>}>
            {o.changedIssues.length === 0 ? (
              <EmptyState title="No recently changed issues" />
            ) : (
              <ul className="space-y-2 text-sm">
                {o.changedIssues.map((i) => (
                  <li key={i.id}>
                    <span className="text-xs text-ink-400">{i.reference}</span> {i.title}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Upcoming meetings">
            {o.upcomingMeetings.length === 0 ? (
              <EmptyState title="No upcoming meetings on record" />
            ) : (
              <ul className="space-y-2 text-sm">
                {o.upcomingMeetings.map((m) => (
                  <li key={m.id}>
                    <p className="font-medium">{m.title}</p>
                    <p className="text-xs text-ink-400">{m.organization.name} · {formatEastern(m.startsAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Upcoming public hearings">
            {o.upcomingHearings.length === 0 ? (
              <EmptyState title="No upcoming hearings on record" />
            ) : (
              <ul className="space-y-2 text-sm">
                {o.upcomingHearings.map((h) => (
                  <li key={h.id}>
                    <p className="font-medium">{h.title}</p>
                    <p className="text-xs text-ink-400">{formatEastern(h.meeting.startsAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Source health" aside={<Link href="/sources" className="text-xs text-ink-400 hover:text-ink-950">Registry →</Link>}>
            <ul className="space-y-1.5 text-sm">
              {(["MONITORED", "DEGRADED", "FAILING", "NOT_IMPLEMENTED"] as const).map((s) => (
                <li key={s} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <StatusDot tone={s === "MONITORED" ? "good" : s === "DEGRADED" ? "warn" : s === "FAILING" ? "bad" : "idle"} />
                    {s.replace("_", " ").toLowerCase()}
                  </span>
                  <span className="tabular-nums">{o.sources.statusCounts[s] ?? 0}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

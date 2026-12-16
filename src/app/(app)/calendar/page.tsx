import { INTEL_INCLUDE, IntelItem } from "@/components/intel-item";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { easternDate } from "@/lib/time/eastern";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  await requireUser();
  const now = new Date();
  const startOfToday = new Date(now.getTime() - 24 * 3600 * 1000);
  const items = await db.intelligenceItem.findMany({
    where: { isTest: false, OR: [{ eventAt: { gte: startOfToday } }, { nextMilestoneAt: { gte: startOfToday } }] },
    include: INTEL_INCLUDE,
    take: 100,
  });
  const dated = items
    .map((i) => ({ i, at: [i.eventAt, i.nextMilestoneAt].filter((d): d is Date => !!d && d >= startOfToday).sort((a, b) => +a - +b)[0] }))
    .sort((a, b) => +a.at - +b.at);
  const groups = new Map<string, typeof dated>();
  for (const d of dated) {
    const key = easternDate(d.at);
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Upcoming" title="Calendar" description="Meetings, hearings and deadlines stated in official documents, by date (Eastern)." />
      {groups.size === 0 ? (
        <EmptyState title="No upcoming dated items yet">Dates appear here only when a source document states them.</EmptyState>
      ) : (
        [...groups.entries()].map(([day, list]) => (
          <section key={day} className="space-y-3">
            <h2 className="font-serif text-xl text-ink-950">
              {new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}
            </h2>
            {list.map(({ i }) => <IntelItem key={i.id} item={i} />)}
          </section>
        ))
      )}
    </div>
  );
}

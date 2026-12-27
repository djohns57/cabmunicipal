import Link from "next/link";
import { ISSUE_LIST_INCLUDE, IssueList } from "@/components/issue-list";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { PlaceTabs } from "@/components/place-tabs";
import { issueWhere } from "@/lib/places";
import { currentPlace } from "@/lib/places-server";

export const metadata = { title: "Issues & Developments" };

export default async function IssuesPage({ searchParams }: { searchParams: Promise<{ view?: string; place?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const closed = sp.view === "closed";
  const { place, live } = await currentPlace(sp.place);
  const [issues, pending] = await Promise.all([
    db.issue.findMany({
      where: { isTest: false, finalDisposition: closed ? { not: null } : null, ...issueWhere(place) },
      orderBy: { lastUpdatedAt: "desc" },
      take: 200,
      include: ISSUE_LIST_INCLUDE,
    }),
    db.issueDocument.count({ where: { matchStatus: "SUGGESTED", issue: { isTest: false } } }),
  ]);
  const tab = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? "border-ink-950 bg-ink-950 text-white" : "border-rule bg-white text-ink-700"}`;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Lifecycle tracking"
        title="Issues & Developments"
        description="Each ongoing matter, from first proposal to final disposition. Status changes made automatically cite a verbatim passage from an official document."
      />
      <PlaceTabs path="/issues" place={place} live={live} keep={{ view: closed ? "closed" : undefined }} />
      <div className="flex flex-wrap items-center gap-2">
        <Link className={tab(!closed)} href="/issues">Open</Link>
        <Link className={tab(closed)} href="/issues?view=closed">Decided or closed</Link>
        {pending ? <span className="text-xs text-high">{pending} suggested link{pending === 1 ? "" : "s"} awaiting your review</span> : null}
      </div>
      <IssueList issues={issues} empty={closed ? "No decided or closed issues yet" : "No open issues yet"} />
    </div>
  );
}

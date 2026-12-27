import { ISSUE_LIST_INCLUDE, IssueList } from "@/components/issue-list";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { PlaceTabs } from "@/components/place-tabs";
import { issueWhere } from "@/lib/places";
import { currentPlace } from "@/lib/places-server";

export const metadata = { title: "Development Tracker" };

export default async function DevelopmentPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  await requireUser();
  const { place, live } = await currentPlace((await searchParams).place);
  const issues = await db.issue.findMany({
    where: { isTest: false, category: { in: ["ZONING_LAND_USE", "DEVELOPMENT", "ECONOMIC_DEVELOPMENT"] }, ...issueWhere(place) },
    orderBy: [{ finalDisposition: { sort: "asc", nulls: "first" } }, { lastUpdatedAt: "desc" }],
    take: 200,
    include: ISSUE_LIST_INCLUDE,
  });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Land use" title="Development Tracker" description="Rezonings, annexations, site plans, subdivisions and economic development projects, open matters first." />
      <PlaceTabs path="/development" place={place} live={live} />
      <IssueList issues={issues} empty="No development matters tracked yet" />
    </div>
  );
}

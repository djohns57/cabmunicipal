import { ISSUE_LIST_INCLUDE, IssueList } from "@/components/issue-list";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const metadata = { title: "Development Tracker" };

export default async function DevelopmentPage() {
  await requireUser();
  const issues = await db.issue.findMany({
    where: { isTest: false, category: { in: ["ZONING_LAND_USE", "DEVELOPMENT", "ECONOMIC_DEVELOPMENT"] } },
    orderBy: [{ finalDisposition: { sort: "asc", nulls: "first" } }, { lastUpdatedAt: "desc" }],
    take: 200,
    include: ISSUE_LIST_INCLUDE,
  });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Land use" title="Development Tracker" description="Rezonings, annexations, site plans, subdivisions and economic development projects, open matters first." />
      <IssueList issues={issues} empty="No development matters tracked yet" />
    </div>
  );
}

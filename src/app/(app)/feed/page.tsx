import Link from "next/link";
import { INTEL_INCLUDE, IntelItem } from "@/components/intel-item";
import { label } from "@/components/source-status";
import { EmptyState, EvidenceLegend, PageHeader } from "@/components/ui";
import type { IntelCategory, Priority } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const metadata = { title: "Intelligence Feed" };

const PRIORITIES = ["CRITICAL", "HIGH", "ROUTINE", "LOW"] as const;
const CATEGORIES = [
  "TOWN_COUNCIL", "CITY_COUNCIL", "COUNTY_COMMISSION", "ZONING_LAND_USE", "PUBLIC_HEARINGS", "DEVELOPMENT", "TRANSPORTATION",
  "UTILITIES_INFRASTRUCTURE", "BUDGET_FINANCE", "PUBLIC_SAFETY", "ADMINISTRATION", "SCHOOLS", "ECONOMIC_DEVELOPMENT", "REGIONAL_STATE",
] as const;

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ priority?: string; category?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const priority = PRIORITIES.find((p) => p === sp.priority) as Priority | undefined;
  const category = CATEGORIES.find((c) => c === sp.category) as IntelCategory | undefined;
  const items = await db.intelligenceItem.findMany({
    where: { isTest: false, ...(priority ? { priority } : {}), ...(category ? { category } : {}) },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 60,
    include: INTEL_INCLUDE,
  });
  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-xs capitalize ${active ? "border-ink-950 bg-ink-950 text-white" : "border-rule bg-white text-ink-700"}`;
  const href = (p?: string, c?: string) => `/feed?${new URLSearchParams({ ...(p ? { priority: p } : {}), ...(c ? { category: c } : {}) })}`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analyzed developments"
        title="Intelligence Feed"
        description="Each item is drawn from an official document. Source facts and verbatim quotes are shown apart from AI analysis, which is labeled."
      />
      <EvidenceLegend />
      <div className="flex flex-wrap gap-2">
        <Link className={chip(!priority)} href={href(undefined, category)}>All priorities</Link>
        {PRIORITIES.map((p) => <Link key={p} className={chip(priority === p)} href={href(p, category)}>{p.toLowerCase()}</Link>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className={chip(!category)} href={href(priority)}>All categories</Link>
        {CATEGORIES.map((c) => <Link key={c} className={chip(category === c)} href={href(priority, c)}>{label(c)}</Link>)}
      </div>
      {items.length === 0 ? (
        <EmptyState title="No analyzed items match">New documents are analyzed every 15 minutes after they are collected.</EmptyState>
      ) : (
        <div className="space-y-4">{items.map((i) => <IntelItem key={i.id} item={i} />)}</div>
      )}
    </div>
  );
}

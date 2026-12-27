import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { PlaceTabs } from "@/components/place-tabs";
import { INTEL_INCLUDE, IntelItem } from "@/components/intel-item";
import { label } from "@/components/source-status";
import { EmptyState, EvidenceLegend, PageHeader } from "@/components/ui";
import type { IntelCategory, Priority } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { itemWhere } from "@/lib/places";
import { currentPlace } from "@/lib/places-server";

export const metadata = { title: "Intelligence Feed" };

const PRIORITIES = ["CRITICAL", "HIGH", "ROUTINE", "LOW"] as const;
const CATEGORIES = [
  "TOWN_COUNCIL", "CITY_COUNCIL", "COUNTY_COMMISSION", "ZONING_LAND_USE", "PUBLIC_HEARINGS", "DEVELOPMENT", "TRANSPORTATION",
  "UTILITIES_INFRASTRUCTURE", "BUDGET_FINANCE", "PUBLIC_SAFETY", "ADMINISTRATION", "SCHOOLS", "ECONOMIC_DEVELOPMENT", "REGIONAL_STATE",
] as const;

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ priority?: string; category?: string; place?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const priority = PRIORITIES.find((p) => p === sp.priority) as Priority | undefined;
  const category = CATEGORIES.find((c) => c === sp.category) as IntelCategory | undefined;
  const { place, live } = await currentPlace(sp.place);
  const items = await db.intelligenceItem.findMany({
    where: { isTest: false, ...(priority ? { priority } : {}), ...(category ? { category } : {}), ...itemWhere(place) },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 60,
    include: INTEL_INCLUDE,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analyzed developments"
        title="Intelligence Feed"
        description="Each item is drawn from an official document. Source facts and verbatim quotes are shown apart from AI analysis, which is labeled."
      />
      <PlaceTabs path="/feed" place={place} live={live} keep={{ priority, category }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action="/feed" className="flex flex-wrap items-center gap-4">
          <input type="hidden" name="place" value={place?.slug ?? "all"} />
          <AutoSubmitSelect name="priority" label="Priority" defaultValue={priority ?? ""}>
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p.charAt(0) + p.slice(1).toLowerCase()}</option>)}
          </AutoSubmitSelect>
          <AutoSubmitSelect name="category" label="Category" defaultValue={category ?? ""}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
          </AutoSubmitSelect>
          <noscript><button className="rounded border border-ink-950 px-2 py-1 text-xs">Apply</button></noscript>
        </form>
        <EvidenceLegend />
      </div>
      {items.length === 0 ? (
        <EmptyState title="No analyzed items match">New documents are analyzed every 15 minutes after they are collected.</EmptyState>
      ) : (
        <div className="space-y-4">{items.map((i) => <IntelItem key={i.id} item={i} />)}</div>
      )}
    </div>
  );
}

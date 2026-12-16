import Link from "next/link";
import { INTEL_INCLUDE, IntelItem } from "@/components/intel-item";
import { label } from "@/components/source-status";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const q = (await searchParams).q?.trim().slice(0, 200) ?? "";
  const term = { contains: q, mode: "insensitive" as const };
  const [items, docs] = q
    ? await Promise.all([
        db.intelligenceItem.findMany({
          where: { isTest: false, OR: [{ headline: term }, { whatHappened: term }, { whyItMatters: term }] },
          orderBy: { createdAt: "desc" },
          take: 30,
          include: INTEL_INCLUDE,
        }),
        db.document.findMany({
          where: { isTest: false, OR: [{ title: term }, { latestVersion: { extractedText: term } }] },
          orderBy: { firstSeenAt: "desc" },
          take: 30,
          include: { source: { select: { name: true } } },
        }),
      ])
    : [[], []];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Archive" title="Search" description="Searches analyzed items and the full text of every collected official document." />
      <form className="flex gap-2" action="/search">
        <input name="q" defaultValue={q} placeholder="e.g. rezoning, Roberta Road, budget" className="w-full max-w-xl rounded-lg border border-rule bg-white px-3 py-2 text-sm" />
        <button className="rounded-lg bg-ink-950 px-4 py-2 text-sm font-medium text-white">Search</button>
      </form>
      {!q ? null : items.length === 0 && docs.length === 0 ? (
        <EmptyState title={`Nothing found for “${q}”`} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-400">Intelligence items ({items.length})</h2>
            {items.map((i) => <IntelItem key={i.id} item={i} />)}
          </div>
          <Panel title={`Source documents (${docs.length})`}>
            <ul className="space-y-2 text-sm">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link className="font-medium hover:underline" href={`/documents/${d.id}`}>{d.title}</Link>
                  <span className="block text-xs text-ink-400">{d.source.name} · {label(d.kind)} · {formatEastern(d.firstSeenAt)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}

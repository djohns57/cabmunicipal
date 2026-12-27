import Link from "next/link";
import { INTEL_INCLUDE, IntelItem } from "@/components/intel-item";
import { label } from "@/components/source-status";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";
import { bodyLabel } from "@/lib/meetings/labels";
import { formatTimestamp } from "@/lib/transcripts/segments";
import { snippet } from "@/lib/search/snippet";
import { PlaceTabs } from "@/components/place-tabs";
import { documentWhere, itemWhere, meetingWhere } from "@/lib/places";
import { currentPlace } from "@/lib/places-server";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; place?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 200) ?? "";
  const { place, live } = await currentPlace(sp.place);
  const orgSlug = place?.org ?? null;
  const term = { contains: q, mode: "insensitive" as const };
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const [items, docs, segs, agenda] = q
    ? await Promise.all([
        db.intelligenceItem.findMany({
          where: { isTest: false, AND: [{ OR: [{ headline: term }, { whatHappened: term }, { whyItMatters: term }] }, itemWhere(place)] },
          orderBy: { createdAt: "desc" },
          take: 30,
          include: INTEL_INCLUDE,
        }),
        db.document.findMany({
          where: { isTest: false, OR: [{ title: term }, { latestVersion: { extractedText: term } }], ...documentWhere(place) },
          orderBy: { firstSeenAt: "desc" },
          take: 30,
          include: { source: { select: { name: true } }, latestVersion: { select: { extractedText: true } } },
        }),
        // Transcript passages, with their meeting and timestamp.
        db.$queryRaw<{ meetingId: string; title: string; startsAt: Date; body: string; org: string; text: string; start: number; timed: boolean }[]>`
          SELECT t."meetingId", o.slug AS org, m.title, m."startsAt", m.body::text AS body, seg->>'text' AS text, (seg->>'start')::float AS start, t.model <> 'imported-text' AS timed
          FROM "Transcript" t JOIN "Meeting" m ON m.id = t."meetingId" JOIN "Organization" o ON o.id = m."organizationId", jsonb_array_elements(t.segments) seg
          WHERE t.status = 'COMPLETE' AND NOT m."isTest" AND seg->>'text' ILIKE ${like} AND (${orgSlug}::text IS NULL OR o.slug = ${orgSlug})
          ORDER BY m."startsAt" DESC, (seg->>'start')::float ASC LIMIT 40`,
        db.agendaItem.findMany({
          where: { OR: [{ title: term }, { sourceExcerpt: term }, { outcomeEvidence: term }], meeting: { isTest: false, ...meetingWhere(place) } },
          orderBy: { meeting: { startsAt: "desc" } },
          take: 30,
          include: { meeting: { select: { id: true, body: true, startsAt: true, organization: { select: { slug: true } } } } },
        }),
      ])
    : [[], [], [], []];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Archive" title="Search" description="Searches analyzed items, agenda items, meeting transcripts and the full text of every collected official document." />
      <PlaceTabs path="/search" place={place} live={live} keep={{ q: q || undefined }} />
      <form className="flex gap-2" action="/search">
        <input type="hidden" name="place" value={place?.slug ?? "all"} />
        <input name="q" defaultValue={q} placeholder="e.g. rezoning, Roberta Road, budget" className="w-full max-w-xl rounded-lg border border-rule bg-white px-3 py-2 text-sm" />
        <button className="rounded-lg bg-ink-950 px-4 py-2 text-sm font-medium text-white">Search</button>
      </form>
      {!q ? null : items.length === 0 && docs.length === 0 && segs.length === 0 && agenda.length === 0 ? (
        <EmptyState title={`Nothing found for “${q}”`} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-400">Intelligence items ({items.length})</h2>
            {items.map((i) => <IntelItem key={i.id} item={i} />)}
          </div>
          <div className="space-y-6">
          {agenda.length ? (
            <Panel title={`Agenda items (${agenda.length})`}>
              <ul className="space-y-2 text-sm">
                {agenda.map((a) => (
                  <li key={a.id}>
                    <Link className="font-medium hover:underline" href={`/meetings/${a.meeting.id}`}>{a.title}</Link>
                    <span className="block text-xs text-ink-400">{bodyLabel(a.meeting.body, a.meeting.organization.slug)} · {formatEastern(a.meeting.startsAt, { timeStyle: undefined, dateStyle: "medium" })}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          {segs.length ? (
            <Panel title={`Transcript passages (${segs.length})`}>
              <ul className="space-y-2 text-sm">
                {segs.map((g, i) => (
                  <li key={i}>
                    <Link className="hover:underline" href={`/meetings/${g.meetingId}${g.timed ? `#t${Math.floor(g.start)}` : ""}`}>“{snippet(g.text, q)}”</Link>
                    <span className="block text-xs text-ink-400">
                      {bodyLabel(g.body, g.org)} · {formatEastern(g.startsAt, { timeStyle: undefined, dateStyle: "medium" })}{g.timed ? ` · at ${formatTimestamp(g.start)}` : ""} · not an official record
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          <Panel title={`Source documents (${docs.length})`}>
            <ul className="space-y-2 text-sm">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link className="font-medium hover:underline" href={`/documents/${d.id}`}>{d.title}</Link>
                  <span className="block text-xs text-ink-400">{d.source.name} · {label(d.kind)} · {formatEastern(d.firstSeenAt)}</span>
                  {d.latestVersion?.extractedText ? <span className="block text-xs text-ink-700">“{snippet(d.latestVersion.extractedText, q)}”</span> : null}
                </li>
              ))}
            </ul>
          </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

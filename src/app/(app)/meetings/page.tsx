import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { PlaceTabs } from "@/components/place-tabs";
import { meetingWhere } from "@/lib/places";
import { currentPlace } from "@/lib/places-server";
import { bodyLabel } from "@/lib/meetings/labels";
import { NAV } from "@/lib/nav";
import { formatEastern } from "@/lib/time/eastern";
import { shareLinks } from "@/lib/transcripts/share-links";
import { transcriptionCost } from "@/lib/transcripts/import";

export const metadata = { title: NAV.find((n) => n.href === "/meetings")!.label };

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  await requireUser();
  const { place, live } = await currentPlace((await searchParams).place);
  const now = new Date();
  const monthStart = new Date(now.toISOString().slice(0, 7) + "-01T00:00:00Z");
  const since90 = new Date(now.getTime() - 90 * 86_400_000);
  const [meetings, videoSources, spend, linkDocs] = await Promise.all([
    db.meeting.findMany({
      // A meeting is shown only while an official record is linked to it.
      where: { isTest: false, documents: { some: {} }, ...meetingWhere(place) },
      orderBy: { startsAt: "desc" },
      take: 100,
      include: {
        organization: { select: { name: true, slug: true } },
        _count: { select: { documents: true, agendaItems: true, transcripts: { where: { status: "COMPLETE" } } } },
      },
    }),
    db.source.findMany({
      where: { category: { in: ["MEETING_VIDEO", "AGENDAS_MINUTES", "PLANNING_ZONING"] }, adapterKey: { in: ["cablecast", "youtube-api", "laserfiche-folder", "civicclerk", "concord-council", "concord-pz"] }, active: true },
      orderBy: { name: "asc" },
      select: { slug: true, name: true, monitoringStatus: true, lastSuccessAt: true },
    }),
    // Paid transcription this month, by government.
    db.transcript.findMany({
      where: { billedSeconds: { gt: 0 }, createdAt: { gte: monthStart } },
      select: { billedSeconds: true, meeting: { select: { organization: { select: { name: true } } } } },
    }),
    // Town emails of the last 90 days that contain a shared recording link.
    db.document.findMany({
      where: { isTest: false, source: { adapterKey: "gmail-notices" }, firstSeenAt: { gte: since90 } },
      orderBy: { firstSeenAt: "desc" },
      take: 200,
      select: { id: true, title: true, firstSeenAt: true, latestVersion: { select: { extractedText: true } } },
    }),
  ]);
  const byOrg = new Map<string, number>();
  for (const t of spend) byOrg.set(t.meeting.organization.name, (byOrg.get(t.meeting.organization.name) ?? 0) + t.billedSeconds);
  const shared = linkDocs.flatMap((d) => shareLinks(d.latestVersion?.extractedText ?? "").map((url) => ({ url, doc: d })));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Meeting intelligence"
        title="Meetings & Agendas"
        description="Meetings found in official agendas, minutes and video channels, newest first. A meeting is listed only when an official source names it and its date. Dates are Eastern; start times are not published in these feeds."
      />
      <PlaceTabs path="/meetings" place={place} live={live} />
      <section className="rounded-xl border border-rule bg-white px-5 py-4 text-sm text-ink-700">
        <p className="font-medium text-ink-950">Where meetings come from</p>
        <ul className="mt-2 space-y-1">
          {videoSources.map((s) => (
            <li key={s.slug}>
              <Link href={`/sources/${s.slug}`} className="underline">{s.name}</Link>{" "}
              <span className="text-ink-400">
                · {s.lastSuccessAt ? `last successful check ${formatEastern(s.lastSuccessAt)}` : `no successful check yet (${s.monitoringStatus.toLowerCase().replace(/_/g, " ")})`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-ink-400">
          Agenda items and outcomes are read from the county archive&apos;s minutes and agendas (Board of Commissioners minutes, Planning and Zoning agendas and minutes); every outcome is quoted from the official record. Harrisburg agendas come from the town&apos;s CivicClerk portal. Not available automatically: Board of Education agendas, and transcripts (the county&apos;s video server does not allow automated downloads and YouTube captions are owner-only), unless you upload a recording or import a transcript. Each meeting page says what is missing and why.
        </p>
      </section>
      <section className="rounded-xl border border-rule bg-white px-5 py-4 text-sm text-ink-700">
        <p className="font-medium text-ink-950">Transcripts</p>
        <p className="mt-1 text-xs">
          Open a meeting to upload its recording for paid transcription, or import a transcript you made with a free tool.
          Paid transcription this month: {byOrg.size === 0 ? "$0.00" : [...byOrg].map(([org, sec]) => `${org} $${transcriptionCost(sec).toFixed(2)}`).join(" · ")}.
        </p>
        {shared.length ? (
          <div className="mt-3">
            <p className="text-xs font-medium text-ink-950">Recording links received by email (open, download, then upload on the meeting page)</p>
            <ul className="mt-1 space-y-1 text-xs">
              {shared.slice(0, 20).map((l, i) => (
                <li key={i}>
                  <a className="underline" href={l.url} target="_blank" rel="noreferrer">{new URL(l.url).host}</a>{" "}
                  <span className="text-ink-400">from <Link className="underline" href={`/documents/${l.doc.id}`}>{l.doc.title}</Link> · {formatEastern(l.doc.firstSeenAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      {meetings.length === 0 ? (
        <EmptyState title="No meetings recorded yet">Meetings appear after the sources above are checked successfully.</EmptyState>
      ) : (
        <ul className="divide-y divide-rule rounded-xl border border-rule bg-white">
          {meetings.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3">
              <div>
                <Link href={`/meetings/${m.id}`} className="font-medium text-ink-950 hover:underline">
                  {bodyLabel(m.body, m.organization.slug)}
                </Link>
                <span className="ml-2 text-sm text-ink-700">{m.title}</span>
              </div>
              <span className="text-xs text-ink-400">
                {formatEastern(m.startsAt, { timeStyle: undefined, dateStyle: "full" })} · {m.status.toLowerCase()} · {m._count.documents} source record{m._count.documents === 1 ? "" : "s"}
                {m.videoUrl ? " · video" : ""}
                {m._count.transcripts ? " · transcript" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

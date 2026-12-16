import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { BODY_LABEL } from "@/lib/meetings/labels";
import { NAV } from "@/lib/nav";
import { formatEastern } from "@/lib/time/eastern";

export const metadata = { title: NAV.find((n) => n.href === "/meetings")!.label };

export default async function MeetingsPage() {
  await requireUser();
  const [meetings, videoSources] = await Promise.all([
    db.meeting.findMany({
      // A meeting is shown only while an official record is linked to it.
      where: { isTest: false, documents: { some: {} } },
      orderBy: { startsAt: "desc" },
      take: 100,
      include: {
        organization: { select: { name: true } },
        _count: { select: { documents: true, agendaItems: true, transcripts: { where: { status: "COMPLETE" } } } },
      },
    }),
    db.source.findMany({
      where: { category: "MEETING_VIDEO", active: true },
      orderBy: { name: "asc" },
      select: { slug: true, name: true, monitoringStatus: true, lastSuccessAt: true },
    }),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Meeting intelligence"
        title="Meetings & Agendas"
        description="Meetings found in official video channels, newest first. A meeting is listed only when an official source names it and its date. Dates are Eastern; start times are not published in these feeds."
      />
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
          Agendas and minutes: the county and town agenda pages are blocked to automated access (access requested), so agenda items and recorded votes are not extracted yet. Transcripts: not yet produced.
        </p>
      </section>
      {meetings.length === 0 ? (
        <EmptyState title="No meetings recorded yet">Meetings appear after the video sources above are checked successfully.</EmptyState>
      ) : (
        <ul className="divide-y divide-rule rounded-xl border border-rule bg-white">
          {meetings.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3">
              <div>
                <Link href={`/meetings/${m.id}`} className="font-medium text-ink-950 hover:underline">
                  {BODY_LABEL[m.body]}
                </Link>
                <span className="ml-2 text-sm text-ink-700">{m.title}</span>
              </div>
              <span className="text-xs text-ink-400">
                {formatEastern(m.startsAt, { timeStyle: undefined, dateStyle: "full" })} · {m.status.toLowerCase()} · {m._count.documents} source record{m._count.documents === 1 ? "" : "s"}
                {m.videoUrl ? " · video" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

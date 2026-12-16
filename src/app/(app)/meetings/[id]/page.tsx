import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";
import { BODY_LABEL } from "@/lib/meetings/labels";

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const m = await db.meeting.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true } },
      documents: { orderBy: { firstSeenAt: "asc" }, include: { source: { select: { name: true } } } },
      agendaItems: { orderBy: { itemNumber: "asc" } },
      transcripts: { where: { status: "COMPLETE" } },
    },
  });
  if (!m) notFound();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={m.organization.name}
        title={`${BODY_LABEL[m.body]} · ${formatEastern(m.startsAt, { timeStyle: undefined, dateStyle: "long" })}`}
        description={`${m.title}. Status: ${m.status.toLowerCase()}. Start time not published by the source.`}
      />
      <Panel title="Recording">
        {m.videoUrl ? (
          <p className="text-sm">
            Official recording: <a className="underline" href={m.videoUrl} rel="noreferrer" target="_blank">{m.videoUrl}</a>
          </p>
        ) : (
          <p className="text-sm text-ink-700">No video-on-demand file is published for this meeting in the sources checked.</p>
        )}
      </Panel>
      <Panel title="Source records">
        <ul className="space-y-2 text-sm">
          {m.documents.map((d) => (
            <li key={d.id}>
              <Link href={`/documents/${d.id}`} className="underline">{d.title}</Link>
              <span className="text-ink-400"> · {d.source.name} · first seen {formatEastern(d.firstSeenAt)}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Agenda items and outcomes">
        {m.agendaItems.length === 0 ? (
          <EmptyState title="No agenda items extracted">Agendas and minutes for this body are not yet reachable by the monitor, so no items, votes or outcomes are shown.</EmptyState>
        ) : (
          <ul className="space-y-2 text-sm">
            {m.agendaItems.map((a) => (
              <li key={a.id}>{a.itemNumber ? `${a.itemNumber}. ` : ""}{a.title} · {a.outcome.toLowerCase()}</li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Transcript">
        {m.transcripts.length === 0 ? (
          <EmptyState title="No transcript">No transcript has been produced for this meeting.</EmptyState>
        ) : (
          <p className="text-sm">{m.transcripts.length} transcript(s) available.</p>
        )}
      </Panel>
    </div>
  );
}

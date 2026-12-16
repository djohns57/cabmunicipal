import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";
import { BODY_LABEL } from "@/lib/meetings/labels";
import { formatTimestamp, type Segment } from "@/lib/transcripts/segments";
import { isTranscribable } from "@/lib/transcripts/eligible";

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const m = await db.meeting.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true } },
      documents: { orderBy: { firstSeenAt: "asc" }, include: { source: { select: { name: true } } } },
      agendaItems: { orderBy: { itemNumber: "asc" } },
      transcripts: { orderBy: { createdAt: "desc" } },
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
        {(() => {
          const t = m.transcripts[0];
          if (!t) {
            return (
              <EmptyState title="No transcript">
                {isTranscribable(m.videoUrl)
                  ? "This recording is queued for transcription (runs hourly)."
                  : "Only county-hosted video files are transcribed. YouTube recordings are linked, not downloaded."}
              </EmptyState>
            );
          }
          const segs = (t.segments as Segment[] | null) ?? [];
          return (
            <div className="space-y-3">
              <p className="text-xs text-ink-400">
                Machine transcript ({t.model} via {t.provider}), {t.status.toLowerCase()}
                {t.durationSec ? ` · recording ${formatTimestamp(t.durationSec)}` : ""}. Not reviewed by a person and may contain errors. Speakers are not identified. Check the recording before relying on any statement or vote.
                {t.error ? ` Last error: ${t.error}` : ""}
              </p>
              {segs.length === 0 ? (
                <p className="text-sm text-ink-700">No text yet.</p>
              ) : (
                <ol className="max-h-[32rem] space-y-1 overflow-y-auto text-sm">
                  {segs.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="shrink-0 font-mono text-xs text-ink-400">{formatTimestamp(s.start)}</span>
                      <span>{s.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })()}
      </Panel>
    </div>
  );
}

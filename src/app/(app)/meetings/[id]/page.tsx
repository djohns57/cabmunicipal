import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";
import { bodyLabel } from "@/lib/meetings/labels";
import { formatTimestamp, type Segment } from "@/lib/transcripts/segments";
import { isTranscribable } from "@/lib/transcripts/eligible";
import { importFilename, transcriptionCost } from "@/lib/transcripts/import";
import { transcriptionModel } from "@/lib/transcripts/run";
import { compareWithMinutes } from "@/lib/transcripts/motions-schema";
import { SubmitButton } from "@/components/submit-button";
import { importTranscript } from "./actions";
import { UploadRecording } from "./upload-recording";

const OUTCOME_LABEL: Record<string, string> = {
  PENDING: "on the agenda",
  APPROVED: "approved",
  APPROVED_AMENDED: "approved as amended",
  REJECTED: "rejected",
  DEFERRED: "deferred",
  WITHDRAWN: "withdrawn",
  TABLED: "tabled",
  NO_ACTION: "no action",
  INFORMATIONAL: "information only",
  UNKNOWN: "outcome not recorded",
};

type DocState = { kind: string; latestVersion: { extractionStatus: string; extractionError: string | null } | null };

/** Why there are no agenda items for this meeting, from what we actually hold. */
function agendaGap(body: string, docs: DocState[], org: string): string {
  const records = docs.filter((d) => d.kind === "MINUTES" || d.kind === "AGENDA");
  if (records.some((d) => d.latestVersion?.extractionStatus === "UNSUPPORTED" && d.latestVersion.extractionError?.startsWith("No text layer"))) {
    return "The official record is a scanned PDF with no text. It is queued to be read by OCR, then its items are extracted (both run hourly).";
  }
  if (records.some((d) => d.latestVersion?.extractionStatus === "EXTRACTED")) {
    return "The official record is stored and queued; items and outcomes are extracted hourly.";
  }
  if (records.length) return "The official record could not be read (see the source record for the error).";
  switch (org) {
    case "city-of-kannapolis":
      return "Kannapolis publishes each meeting's agenda packet on its CivicClerk portal, usually the Thursday before the meeting. Council minutes are not posted separately; they appear in a later packet when Council approves them.";
    case "town-of-mount-pleasant":
      return "Mount Pleasant agendas and minutes come from the town's Agendas & Minutes pages once the clerk posts them.";
    case "town-of-midland":
      return "Midland agendas and minutes come from the town's Agendas, Minutes & Ordinances page once the clerk posts them; minutes usually follow after the next meeting approves them.";
  }
  switch (body) {
    case "COUNTY_COMMISSION":
      return "Adopted minutes come from the county's public archive, usually a month or two after the meeting once the Board approves them. Agendas are not available: the county website blocks automated access and the archive's agenda folder stops in 2022.";
    case "PLANNING_BOARD":
      return "Agendas and minutes come from the county's public archive when the clerk files them.";
    case "TOWN_COUNCIL":
      return "Harrisburg agendas come from the town's CivicClerk portal once the clerk publishes them (usually a few days before the meeting). The portal has not published minutes, so outcomes are not available yet.";
    case "CITY_COUNCIL":
      return "Concord agendas and minutes come from the city's Council Agenda page once the clerk posts them; minutes usually follow a month or two later, after Council approves them.";
    case "SCHOOL_BOARD":
      return "Board of Education agendas and minutes are not published in any source the monitor can reach, so no items or outcomes are available.";
    default:
      return "No agenda or minutes for this meeting are available from the sources monitored.";
  }
}

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const m = await db.meeting.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true, slug: true } },
      documents: {
        orderBy: { firstSeenAt: "asc" },
        include: { source: { select: { name: true } }, latestVersion: { select: { extractionStatus: true, extractionError: true, extractorVersion: true } } },
      },
      agendaItems: { orderBy: { itemNumber: "asc" } },
      transcripts: { orderBy: { createdAt: "desc" } },
      motions: { orderBy: { startSec: "asc" }, include: { agendaItem: { select: { title: true, itemNumber: true, outcome: true } } } },
    },
  });
  if (!m) notFound();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={m.organization.name}
        title={`${bodyLabel(m.body, m.organization.slug)} · ${formatEastern(m.startsAt, { timeStyle: undefined, dateStyle: "long" })}`}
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
          <EmptyState title="No agenda items yet">{agendaGap(m.body, m.documents, m.organization.slug)}</EmptyState>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-ink-400">
              Read from the official {m.documents.some((d) => d.kind === "MINUTES") ? "minutes" : "agenda"} by AI. Every title, excerpt, outcome and vote is copied from the document and was
              checked word for word against its text; an outcome without such a quote shows as unknown. Open the source record to confirm.
            </p>
            <ul className="space-y-3 text-sm">
              {m.agendaItems.map((a) => (
                <li key={a.id} className="space-y-1">
                  <p>
                    <span className="font-medium">{a.itemNumber ? `${a.itemNumber}. ` : ""}{a.title}</span>
                    <span className="text-ink-400"> · {OUTCOME_LABEL[a.outcome]}{a.isPublicHearing ? " · public hearing" : ""}</span>
                  </p>
                  {a.outcomeEvidence ? <p className="text-ink-700">“{a.outcomeEvidence}”</p> : a.sourceExcerpt ? <p className="text-ink-700">“{a.sourceExcerpt}”</p> : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
      {m.motions.length ? (
        <Panel title="Motions and votes heard in the recording">
          <div className="space-y-3">
            <p className="text-xs text-ink-400">
              Read by AI ({m.motions[0].aiModel}, {m.motions[0].promptVersion}) from the transcript below. Every quote was checked word for word against the transcript; a result
              that could not be found shows as not heard. Movers, seconders and individual votes are not shown because the transcript does not identify speakers. Not an official
              record: the adopted minutes are.
            </p>
            <ul className="space-y-3 text-sm">
              {m.motions.map((mo) => {
                const cmp = compareWithMinutes(mo.result, mo.agendaItem?.outcome);
                const yt = m.videoUrl && /youtube\.com\/watch/.test(m.videoUrl) ? `${m.videoUrl}&t=${mo.startSec}s` : null;
                return (
                  <li key={mo.id} className="space-y-1">
                    <p className="text-xs text-ink-400">
                      <a className="font-mono underline" href={`#t${mo.startSec}`}>{formatTimestamp(mo.startSec)}</a>
                      {yt ? <> · <a className="underline" href={yt} target="_blank" rel="noreferrer">watch</a></> : null}
                      {" · "}
                      <span className={mo.result === "CARRIED" ? "text-fact" : mo.result === "FAILED" ? "text-critical" : ""}>{mo.result === "CARRIED" ? "carried" : mo.result === "FAILED" ? "failed" : "result not heard"}</span>
                      {mo.agendaItem ? ` · agenda: ${mo.agendaItem.itemNumber ? `${mo.agendaItem.itemNumber}. ` : ""}${mo.agendaItem.title}` : ""}
                      {cmp === "matches" ? " · matches the minutes" : cmp === "differs" ? " · DIFFERS from the minutes, check the record" : cmp === "no-minutes" && mo.agendaItem ? " · no minutes to compare yet" : ""}
                    </p>
                    <p className="text-ink-700">“{mo.motionText}”</p>
                    {mo.voteText || mo.resultText ? <p className="text-xs text-ink-400">Heard: “{[mo.voteText, mo.resultText].filter(Boolean).join(" … ")}”</p> : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </Panel>
      ) : null}
      <Panel title="Transcript">
        {(() => {
          const t = m.transcripts.find((x) => x.status === "COMPLETE") ?? m.transcripts[0];
          const addForms = (
            <div className="mt-4 space-y-4 border-t border-rule pt-4">
              <UploadRecording meetingId={m.id} />
              <p className="text-xs text-ink-400">
                Paid transcription by {transcriptionModel()}, about ${(0.36).toFixed(2)} per hour of audio. Only upload recordings you are allowed to use.
              </p>
              <form action={importTranscript} className="space-y-1 text-sm">
                <input type="hidden" name="meetingId" value={m.id} />
                <label className="font-medium">Or import a transcript you made elsewhere, free (e.g. Buzz or TurboScribe): .srt, .vtt, .sbv or .txt</label>
                <div className="flex items-center gap-2">
                  <input type="file" name="file" accept=".srt,.vtt,.sbv,.txt" required className="text-sm" />
                  <SubmitButton pendingText="Importing…" className="rounded-lg border border-rule px-3 py-1 text-sm">Import</SubmitButton>
                </div>
              </form>
            </div>
          );
          if (!t) {
            return (
              <>
                <EmptyState title="No transcript">
                  {isTranscribable(m.videoUrl)
                    ? "Transcription is built but paused: the county's video server (its robots.txt) does not allow automated downloads of media files. It starts on its own once the county allows it."
                    : m.videoUrl
                      ? "YouTube recordings are linked, not downloaded, and YouTube lets only the channel owner download captions. A transcript appears here if the town emails the meeting's caption file to the notices inbox, or if you add one below."
                      : "No recording file is published for this meeting."}
                </EmptyState>
                {addForms}
              </>
            );
          }
          const segs = (t.segments as Segment[] | null) ?? [];
          const timed = t.model !== "imported-text";
          const done = t.billedSeconds ? ` · ${formatTimestamp(t.billedSeconds)} transcribed, about $${transcriptionCost(t.billedSeconds).toFixed(2)}` : "";
          const caveat = "Speakers are not identified. Check the recording before relying on any statement or vote.";
          const labelText =
            t.origin === "caption-file" ? `Caption file sent by the government by email${t.durationSec ? ` · recording ${formatTimestamp(t.durationSec)}` : ""}. Captions may be automatic and are not an official record. ${caveat}`
            : t.origin === "third-party-captions" ? (t.status === "COMPLETE" ? `YouTube captions fetched through ${t.provider}, a third-party service. These are usually YouTube's automatic captions: unofficial, often mis-hear names, and not an official record. ${caveat}` : `No YouTube captions could be fetched through ${t.provider}. Import or upload below instead.`)
            : t.origin === "import" ? `Transcript file you imported (${importFilename(t.recordingUrl) ?? "file"}), made outside this app and not checked by it. Not an official record. ${caveat}`
            : `Machine transcript (${t.model} via ${t.provider}) of ${t.origin === "upload" ? "a recording you uploaded" : "the official recording"}, ${t.status.toLowerCase()}${t.durationSec ? ` · recording ${formatTimestamp(t.durationSec)}` : ""}${done}. Not reviewed by a person and may contain errors. Not an official record. ${caveat}`;
          return (
            <div className="space-y-3">
              <p className="text-xs text-ink-400">
                {labelText}
                {t.error ? ` Last error: ${t.error}` : ""}
              </p>
              {segs.length === 0 ? (
                t.status === "FAILED" && t.origin === "third-party-captions" ? null : <p className="text-sm text-ink-700">{t.status === "PENDING" ? "Queued: transcription runs every 20 minutes in the background." : "No text yet."}</p>
              ) : (
                <ol className="max-h-[32rem] space-y-1 overflow-y-auto text-sm">
                  {segs.map((s, i) => (
                    <li key={i} id={timed ? `t${Math.floor(s.start)}` : undefined} className="flex gap-3">
                      {timed ? <span className="shrink-0 font-mono text-xs text-ink-400">{formatTimestamp(s.start)}</span> : null}
                      <span>{s.text}</span>
                    </li>
                  ))}
                </ol>
              )}
              {m.transcripts.length > 1 ? <p className="text-xs text-ink-400">{m.transcripts.length - 1} other transcript record(s) for this meeting.</p> : null}
              {addForms}
            </div>
          );
        })()}
      </Panel>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { label } from "@/components/source-status";
import { EvidenceBadge, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatEastern } from "@/lib/time/eastern";
import { reviewMatch, setStatus } from "../actions";

const STATUSES = ["PROPOSED", "UNDER_REVIEW", "HEARING_SCHEDULED", "PENDING_DECISION", "APPROVED", "APPROVED_WITH_CONDITIONS", "REJECTED", "DEFERRED", "WITHDRAWN", "IN_PROGRESS", "COMPLETED", "CLOSED", "UNKNOWN"];

export default async function IssuePage({ params }: { params: Promise<{ reference: string }> }) {
  await requireUser();
  const { reference } = await params;
  const issue = await db.issue.findUnique({
    where: { reference },
    include: {
      area: true,
      organizations: { include: { organization: true } },
      events: { orderBy: { occurredAt: "desc" } },
      links: { where: { matchStatus: { not: "REJECTED" } }, orderBy: { createdAt: "desc" }, include: { intelligenceItem: true, document: { select: { id: true, title: true } } } },
    },
  });
  if (!issue) notFound();
  const suggested = issue.links.filter((l) => l.matchStatus === "SUGGESTED");
  const confirmed = issue.links.filter((l) => l.matchStatus === "CONFIRMED");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`${issue.reference} · ${label(issue.category)} · ${issue.area?.name ?? ""}`}
        title={issue.title}
        description={issue.description}
        actions={<span className="rounded bg-ink-950 px-3 py-1 text-sm capitalize text-white">{label(issue.status)}</span>}
      />
      {suggested.length ? (
        <Panel title="Suggested links: confirm or reject">
          <ul className="space-y-3 text-sm">
            {suggested.map((l) => (
              <li key={l.id} className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{l.intelligenceItem?.headline ?? l.document?.title}</p>
                  <p className="text-xs text-ink-400">Confidence {l.matchConfidence.toLowerCase()}: {l.matchRationale}</p>
                </div>
                <form action={reviewMatch} className="flex gap-2">
                  <input type="hidden" name="linkId" value={l.id} />
                  <button name="decision" value="CONFIRMED" className="rounded border border-rule px-3 py-1 text-xs">Same matter</button>
                  <button name="decision" value="REJECTED" className="rounded border border-rule px-3 py-1 text-xs">Not related</button>
                </form>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title="Timeline">
            <ol className="space-y-4">
              {issue.events.map((e) => (
                <li key={e.id} className="border-l-2 border-rule pl-4">
                  <p className="text-xs text-ink-400">
                    {formatEastern(e.occurredAt)}
                    {e.toStatus ? <> · <span className="capitalize">{label(e.fromStatus ?? "UNKNOWN")} → {label(e.toStatus)}</span></> : null}
                    {e.aiModel ? <> · <EvidenceBadge kind="AI_INTERPRETATION" /> linked by {e.aiModel}</> : " · entered by owner"}
                  </p>
                  <p className="mt-1 text-sm text-ink-950">{e.description}</p>
                  {e.evidenceExcerpt ? <blockquote className="mt-1 border-l-2 border-fact pl-3 text-sm italic text-ink-700">“{e.evidenceExcerpt}”</blockquote> : null}
                  <p className="mt-1 text-xs">
                    {e.evidenceDocumentId ? <Link className="underline" href={`/documents/${e.evidenceDocumentId}`}>Source document</Link> : null}
                    {e.evidenceUrl ? <> · <a className="underline" href={e.evidenceUrl} target="_blank" rel="noreferrer">Official page</a></> : null}
                  </p>
                </li>
              ))}
              {issue.events.length === 0 ? <p className="text-sm text-ink-400">No events yet.</p> : null}
            </ol>
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Details">
            <dl className="space-y-2 text-sm">
              <div><dt className="text-xs text-ink-400">First detected</dt><dd>{formatEastern(issue.firstDetectedAt)}</dd></div>
              <div><dt className="text-xs text-ink-400">Last update</dt><dd>{formatEastern(issue.lastUpdatedAt)}</dd></div>
              <div><dt className="text-xs text-ink-400">Next milestone</dt><dd>{issue.nextMilestone ?? "—"}{issue.nextMilestoneAt ? ` (${formatEastern(issue.nextMilestoneAt)})` : ""}</dd></div>
              <div><dt className="text-xs text-ink-400">Location</dt><dd>{issue.locationText ?? "—"}</dd></div>
              <div><dt className="text-xs text-ink-400">Parcels / cases</dt><dd>{issue.parcelIds.join(", ") || "—"}</dd></div>
              <div><dt className="text-xs text-ink-400">Organizations</dt><dd>{issue.organizations.map((o) => o.organization.name).join(", ") || "—"}</dd></div>
            </dl>
          </Panel>
          <Panel title={`Linked sources (${confirmed.length})`}>
            <ul className="space-y-2 text-sm">
              {confirmed.map((l) => (
                <li key={l.id}>{l.document ? <Link className="underline" href={`/documents/${l.document.id}`}>{l.intelligenceItem?.headline ?? l.document.title}</Link> : l.intelligenceItem?.headline}</li>
              ))}
            </ul>
          </Panel>
          <Panel title="Record a status change">
            <form action={setStatus} className="space-y-2 text-sm">
              <input type="hidden" name="issueId" value={issue.id} />
              <select name="status" defaultValue={issue.status} className="w-full rounded border border-rule px-2 py-1">
                {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
              <input name="note" required minLength={3} placeholder="What happened (required)" className="w-full rounded border border-rule px-2 py-1" />
              <input name="evidenceUrl" type="url" placeholder="Official source URL (optional)" className="w-full rounded border border-rule px-2 py-1" />
              <button className="rounded bg-ink-950 px-3 py-1 text-white">Save</button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}

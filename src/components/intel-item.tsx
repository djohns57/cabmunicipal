import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { formatEastern } from "@/lib/time/eastern";
import { itemDates } from "@/lib/time/item-dates";
import { label } from "./source-status";
import { EvidenceBadge } from "./ui";

export const INTEL_INCLUDE = {
  organization: { select: { name: true } },
  areas: { include: { area: { select: { name: true } } } },
  sources: { include: { document: { select: { id: true, title: true, canonicalUrl: true, firstSeenAt: true, meeting: { select: { startsAt: true } } } } } },
} satisfies Prisma.IntelligenceItemInclude;

export type IntelItemRow = Prisma.IntelligenceItemGetPayload<{ include: typeof INTEL_INCLUDE }>;

const PRIORITY = {
  CRITICAL: "bg-critical text-white",
  HIGH: "bg-high/15 text-high",
  ROUTINE: "bg-paper text-ink-700",
  LOW: "bg-paper text-ink-400",
} as const;

export function intelDates(item: IntelItemRow): string {
  const primary = item.sources.find((s) => s.isPrimary) ?? item.sources[0];
  return itemDates({ meetingAt: primary?.document.meeting?.startsAt, publishedAt: item.publishedAt, foundAt: primary?.document.firstSeenAt });
}

export function IntelItem({ item }: { item: IntelItemRow }) {
  const dates = intelDates(item);
  const entities = (item.entities ?? {}) as { validationNotes?: string[] };
  return (
    <article className="rounded-xl border border-rule bg-white px-5 py-4">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`rounded px-2 py-0.5 font-semibold uppercase tracking-wider ${PRIORITY[item.priority]}`}>{item.priority}</span>
        <span className="rounded bg-paper px-2 py-0.5 capitalize text-ink-700">{label(item.category)}</span>
        <EvidenceBadge kind={item.evidenceType} />
        <span className="text-ink-400">
          {item.organization?.name} · {item.areas.map((a) => a.area.name).join(", ")}
        </span>
        {dates ? <span className="font-medium text-ink-700">{dates}</span> : null}
      </div>
      <h3 className="mt-2 font-serif text-lg text-ink-950">{item.headline}</h3>
      <p className="mt-1 text-sm text-ink-950">{item.whatHappened}</p>
      {item.sources.map((s) =>
        s.excerpt ? (
          <blockquote key={s.documentId} className="mt-2 border-l-2 border-fact pl-3 text-sm italic text-ink-700">
            “{s.excerpt}”
          </blockquote>
        ) : null,
      )}
      <div className="mt-3 rounded-lg bg-analysis-bg/60 px-3 py-2 text-sm">
        <p className="mb-1"><EvidenceBadge kind="AI_INTERPRETATION" /></p>
        <p className="text-ink-950">{item.whyItMatters}</p>
        {item.implications ? <p className="mt-1 text-ink-700">{item.implications}</p> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-400">
        {item.eventAt ? <span>Event: {formatEastern(item.eventAt)}</span> : null}
        {item.nextMilestone ? <span>Next: {item.nextMilestone}{item.nextMilestoneAt ? ` (${formatEastern(item.nextMilestoneAt)})` : ""}</span> : null}
        <span>Confidence {item.confidence.toLowerCase()}</span>
        {item.sources.map((s) => (
          <Link key={s.documentId} href={`/documents/${s.document.id}`} className="underline">Source: {s.document.title}</Link>
        ))}
        <span>Analysis by {item.aiModel}</span>
      </div>
      {entities.validationNotes?.length ? <p className="mt-2 text-xs text-unverified">{entities.validationNotes.join(" ")}</p> : null}
    </article>
  );
}

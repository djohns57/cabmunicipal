import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-b border-rule pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">{eyebrow}</p> : null}
        <h1 className="mt-1 font-serif text-3xl text-ink-950">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm text-ink-700">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function Panel({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-xl border border-rule bg-white">
      <header className="flex items-center justify-between border-b border-rule px-5 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-700">{title}</h2>
        {aside}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, note, tone = "default" }: { label: string; value: ReactNode; note?: string; tone?: "default" | "warn" | "bad" | "good" }) {
  const toneClass = { default: "text-ink-950", warn: "text-high", bad: "text-critical", good: "text-fact" }[tone];
  return (
    <div className="rounded-xl border border-rule bg-white px-5 py-4">
      <p className="text-xs font-medium text-ink-400">{label}</p>
      <p className={`mt-1 font-serif text-2xl ${toneClass}`}>{value}</p>
      {note ? <p className="mt-1 text-xs text-ink-400">{note}</p> : null}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-rule bg-paper/60 px-5 py-8 text-center">
      <p className="text-sm font-medium text-ink-700">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-md text-xs text-ink-400">{children}</div> : null}
    </div>
  );
}

const EVIDENCE = {
  CONFIRMED_FACT: { label: "Confirmed", cls: "bg-fact-bg text-fact" },
  OFFICIAL_PROPOSAL: { label: "Proposal", cls: "bg-proposal-bg text-proposal" },
  PUBLIC_COMMENT: { label: "Public comment", cls: "bg-unverified-bg text-unverified" },
  AI_INTERPRETATION: { label: "AI analysis", cls: "bg-analysis-bg text-analysis" },
  UNVERIFIED: { label: "Unverified", cls: "bg-unverified-bg text-unverified" },
} as const;

export type EvidenceKind = keyof typeof EVIDENCE;

export function EvidenceBadge({ kind }: { kind: EvidenceKind }) {
  const e = EVIDENCE[kind];
  return <span className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${e.cls}`}>{e.label}</span>;
}

export function EvidenceLegend() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-400">
      <span>Evidence key:</span>
      {(Object.keys(EVIDENCE) as EvidenceKind[]).map((k) => (
        <EvidenceBadge key={k} kind={k} />
      ))}
    </div>
  );
}

export function StatusDot({ tone }: { tone: "good" | "warn" | "bad" | "idle" }) {
  const cls = { good: "bg-fact", warn: "bg-high", bad: "bg-critical", idle: "bg-ink-300" }[tone];
  return <span className={`inline-block size-2 rounded-full ${cls}`} aria-hidden />;
}

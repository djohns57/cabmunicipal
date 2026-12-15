import { NAV } from "@/lib/nav";
import { CURRENT_PHASE, PHASES } from "@/lib/phases";
import { PageHeader } from "./ui";

/** Honest placeholder for a section whose pipeline is not built yet. */
export function PhaseNotice({ href }: { href: string }) {
  const item = NAV.find((n) => n.href === href)!;
  const phase = PHASES[item.phase - 1];
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`Operational in Phase ${item.phase}`} title={item.label} description={item.description} />
      <div className="rounded-xl border border-rule bg-white p-6">
        <p className="text-sm font-semibold text-ink-950">Not operational yet</p>
        <p className="mt-2 max-w-2xl text-sm text-ink-700">
          This section has no data pipeline behind it yet, so it shows nothing rather than sample content. It arrives in{" "}
          <strong>Phase {phase.number}: {phase.name}</strong> — {phase.deliverable}
        </p>
        <p className="mt-4 text-xs text-ink-400">Current build phase: {CURRENT_PHASE} of {PHASES.length}.</p>
      </div>
    </div>
  );
}

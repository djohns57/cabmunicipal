// Agenda items and outcomes read from official agendas and minutes. The model
// must copy text verbatim; anything it cannot back with a quote that is found in
// the source text is dropped or downgraded (no invented votes or outcomes).
import { z } from "zod";
import type { AgendaOutcome } from "@/generated/prisma/client";
import { quoteIsInSource } from "@/lib/analysis/validate";

export const AGENDA_PROMPT_VERSION = "agenda-1";

export const OUTCOMES = ["APPROVED", "APPROVED_AMENDED", "REJECTED", "DEFERRED", "WITHDRAWN", "TABLED", "NO_ACTION", "INFORMATIONAL", "UNKNOWN"] as const;

export const AgendaExtraction = z.object({
  items: z.array(
    z.object({
      itemNumber: z.string().nullable().describe("The item's own label as printed, e.g. 'C-1' or '5.a'; null if none"),
      title: z.string().describe("The item's heading, copied from the document"),
      excerpt: z.string().describe("A verbatim passage (one or two sentences) from the document about this item"),
      isPublicHearing: z.boolean(),
      proposedAction: z.string().nullable().describe("The action requested, verbatim, if stated"),
      outcome: z.enum(OUTCOMES).describe("Only from minutes. UNKNOWN when the document does not record one"),
      outcomeEvidence: z.string().nullable().describe("Verbatim sentence recording the outcome (e.g. 'UPON MOTION of ... the Board approved ...'); null if none"),
      voteSummary: z.string().nullable().describe("Verbatim vote wording (e.g. 'unanimously carried', 'carried 4-1 with Commissioner X opposing'); null if none"),
    }),
  ),
});
export type AgendaExtraction = z.infer<typeof AgendaExtraction>;

export const AGENDA_SYSTEM_PROMPT = [
  "You read official local-government agendas and adopted minutes and list their agenda items.",
  "Copy titles, excerpts, actions, outcome evidence and vote wording verbatim from the text. Never paraphrase inside those fields.",
  "Never invent an item, a vote, a mover, a seconder, an outcome or a speaker. If the text does not record an outcome, use UNKNOWN (minutes) and leave evidence and vote null.",
  "For an agenda (not minutes) every outcome is UNKNOWN: an agenda records what is proposed, not what happened.",
  "Skip procedural items with no substance (call to order, pledge, invocation, adjournment).",
  "Return at most 60 items, in document order.",
].join("\n");

export type ValidatedAgendaItem = {
  itemNumber: string | null;
  title: string;
  excerpt: string;
  isPublicHearing: boolean;
  proposedAction: string | null;
  outcome: AgendaOutcome;
  outcomeEvidence: string | null;
  voteSummary: string | null;
};

/**
 * Keeps an item only if its excerpt is found in the source. An outcome stands
 * only on minutes, with evidence found in the source; otherwise it becomes
 * PENDING (agenda) or UNKNOWN (minutes). Vote wording is kept only if found.
 */
export function validateAgendaItems(items: AgendaExtraction["items"], source: string, isMinutes: boolean): ValidatedAgendaItem[] {
  const seen = new Set<string>();
  const out: ValidatedAgendaItem[] = [];
  for (const raw of items) {
    const title = raw.title.replace(/\s+/g, " ").trim().slice(0, 500);
    if (!title || !quoteIsInSource(raw.excerpt, source)) continue;
    const key = `${raw.itemNumber ?? ""}|${title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const evidenceOk = isMinutes && raw.outcomeEvidence != null && quoteIsInSource(raw.outcomeEvidence, source);
    const outcome: AgendaOutcome = !isMinutes ? "PENDING" : evidenceOk && raw.outcome !== "UNKNOWN" ? raw.outcome : "UNKNOWN";
    out.push({
      itemNumber: raw.itemNumber?.trim().slice(0, 40) || null,
      title,
      excerpt: raw.excerpt.trim().slice(0, 1500),
      isPublicHearing: raw.isPublicHearing,
      proposedAction: raw.proposedAction && quoteIsInSource(raw.proposedAction, source) ? raw.proposedAction.trim().slice(0, 1000) : null,
      outcome,
      outcomeEvidence: evidenceOk ? raw.outcomeEvidence!.trim().slice(0, 1500) : null,
      voteSummary: isMinutes && raw.voteSummary && evidenceOk && quoteIsInSource(raw.voteSummary, source) ? raw.voteSummary.trim().slice(0, 500) : null,
    });
  }
  return out;
}

// Pure helpers for issue tracking: what to track, candidate scoring, references.
import type { IntelCategory, IssueStatus } from "@/generated/prisma/client";

export const TRACKED_CATEGORIES: IntelCategory[] = [
  "ZONING_LAND_USE", "DEVELOPMENT", "PUBLIC_HEARINGS", "TRANSPORTATION", "UTILITIES_INFRASTRUCTURE", "BUDGET_FINANCE", "ECONOMIC_DEVELOPMENT",
];

export function isTrackable(item: { category: IntelCategory; priority: string; evidenceType: string }): boolean {
  if (item.evidenceType === "UNVERIFIED") return false;
  return TRACKED_CATEGORIES.includes(item.category) && (item.priority === "CRITICAL" || item.priority === "HIGH" || item.evidenceType === "OFFICIAL_PROPOSAL");
}

export const FINAL_STATUSES: IssueStatus[] = ["APPROVED", "APPROVED_WITH_CONDITIONS", "REJECTED", "WITHDRAWN", "COMPLETED", "CLOSED"];

const STOP = new Set("the a an of and or to for in on at by with from town county board public hearing notice request meeting new proposed".split(" "));

export function tokens(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9-]{3,}/g)?.filter((t) => !STOP.has(t)) ?? []);
}

/** Case numbers, parcel ids and similar identifiers (e.g. RZON2026-00012, PIN 5528-12-3456). */
export function identifiers(text: string): Set<string> {
  const ids = text.match(/\b(?:\d{4}-\d{2}-\d{4}|\d{10}|[A-Z]{2,6}-?\d{2,4}-\d{2,6})\b/g) ?? [];
  return new Set(ids.map((s) => s.replace(/\s+/g, "-").toUpperCase()));
}

/** Score an open issue as a candidate for an item. Shared identifiers dominate. */
export function candidateScore(itemText: string, issueText: string): number {
  const shared = [...identifiers(itemText)].filter((id) => identifiers(issueText).has(id)).length;
  const a = tokens(itemText);
  const b = tokens(issueText);
  const overlap = [...a].filter((t) => b.has(t)).length;
  const jaccard = overlap / Math.max(1, new Set([...a, ...b]).size);
  return shared * 10 + jaccard;
}

export function referencePrefix(areaSlug: string | undefined): string {
  const PREFIX: Record<string, string> = { harrisburg: "HBG", concord: "CON", kannapolis: "KAN", "mount-pleasant": "MTP", midland: "MID", "cabarrus-county": "CAB" };
  return PREFIX[areaSlug ?? ""] ?? "REG";
}

export function formatReference(prefix: string, year: number, n: number): string {
  return `${prefix}-${year}-${String(n).padStart(4, "0")}`;
}

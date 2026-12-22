// Checks applied to model output before anything is stored. The model's word
// is never trusted for provenance: quotes must be found in the source text.
import type { AnalysisItem } from "./schema";

const CATEGORIES = new Set([
  "TOWN_COUNCIL", "CITY_COUNCIL", "COUNTY_COMMISSION", "ZONING_LAND_USE", "PUBLIC_HEARINGS", "DEVELOPMENT", "TRANSPORTATION",
  "UTILITIES_INFRASTRUCTURE", "BUDGET_FINANCE", "PUBLIC_SAFETY", "ADMINISTRATION", "SCHOOLS", "ECONOMIC_DEVELOPMENT", "REGIONAL_STATE",
]);

function squash(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function quoteIsInSource(quote: string, source: string): boolean {
  const q = squash(quote).replace(/^["'.…\s]+|["'.…\s]+$/g, "");
  return q.length >= 12 && squash(source).includes(q);
}

/** Parses an Eastern date or date-time string to a Date, or null. */
export function parseEasternDate(value: string | null): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h = "12", mi = "00"] = m;
  // Interpret as America/New_York wall time: find the zone offset at that instant.
  const guess = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value]),
  );
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  const result = new Date(guess + (guess - wall));
  return Number.isNaN(result.getTime()) || +y < 2000 || +y > 2100 ? null : result;
}

export type ValidatedItem = AnalysisItem & { quoteVerified: boolean; notes: string[] };

export function validateItem(item: AnalysisItem, sourceText: string): ValidatedItem {
  const notes: string[] = [];
  const quoteVerified = quoteIsInSource(item.supportingQuote, sourceText);
  let { evidenceType, confidence, priority } = item;
  if (!quoteVerified) {
    notes.push("Supporting quote not found verbatim in source; downgraded to unverified.");
    evidenceType = "UNVERIFIED";
    confidence = "LOW";
    if (priority === "CRITICAL") priority = "HIGH";
  }
  const secondaryCategories = item.secondaryCategories.filter((c) => CATEGORIES.has(c) && c !== item.category);
  for (const [key, value] of [["eventDate", item.eventDate], ["nextMilestoneDate", item.nextMilestoneDate]] as const) {
    if (value && !parseEasternDate(value)) notes.push(`Dropped unparseable ${key} "${value}".`);
  }
  return {
    ...item,
    evidenceType,
    confidence,
    priority,
    secondaryCategories,
    eventDate: parseEasternDate(item.eventDate) ? item.eventDate : null,
    nextMilestoneDate: parseEasternDate(item.nextMilestoneDate) ? item.nextMilestoneDate : null,
    quoteVerified,
    notes,
  };
}

/** Lines present in the new text but not the old: what a page change added. */
export function addedLines(previous: string, current: string): string {
  const old = new Set(previous.split("\n").map((l) => l.trim()).filter(Boolean));
  return current
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !old.has(l))
    .join("\n");
}

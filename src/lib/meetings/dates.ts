// Meeting dates from the publisher's own titles ("boe ws 12072026", "comm261116",
// "Regular Meeting - December 7, 2026"). Returns an Eastern calendar date
// (YYYY-MM-DD) or null; never guesses from upload time alone.
import { easternDate } from "@/lib/time/eastern";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function iso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. Feb 30
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}


function daysApart(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
}

/** Candidate dates written in a title, in the order found. */
export function datesInTitle(title: string): string[] {
  const out: string[] = [];
  const t = title.toLowerCase();
  // "December 7, 2026" / "Dec. 7 2026"
  for (const m of t.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g)) {
    const month = MONTHS.findIndex((n) => n.startsWith(m[1].slice(0, 3))) + 1;
    const v = iso(+m[3], month, +m[2]);
    if (v) out.push(v);
  }
  // 12/07/2026, 12-7-26, 12.07.2026
  for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/g)) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    const v = iso(y, +m[1], +m[2]);
    if (v) out.push(v);
  }
  // 2026-12-07
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const v = iso(+m[1], +m[2], +m[3]);
    if (v) out.push(v);
  }
  // Compact digits glued to words: 12072026 (mmddyyyy), 261116 (yymmdd), 110926 (mmddyy)
  for (const m of t.matchAll(/(?<!\d)(\d{8}|\d{6})(?!\d)/g)) {
    const s = m[1];
    if (s.length === 8) {
      const v = iso(+s.slice(4), +s.slice(0, 2), +s.slice(2, 4)) ?? iso(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6));
      if (v) out.push(v);
    } else {
      const a = +s.slice(0, 2);
      const v = a > 12
        ? iso(2000 + a, +s.slice(2, 4), +s.slice(4)) // yymmdd
        : iso(2000 + +s.slice(4), a, +s.slice(2, 4)); // mmddyy
      if (v) out.push(v);
    }
  }
  return out;
}

/**
 * The meeting date: a date written in the title if it is within 60 days of the
 * reference date (air or upload date), otherwise the reference date itself when
 * `fallbackToReference` is set, otherwise null.
 */
export function meetingDate(title: string, reference?: Date, fallbackToReference = false): string | null {
  const ref = reference ? easternDate(reference) : null;
  const found = datesInTitle(title).find((d) => !ref || daysApart(d, ref) <= 60);
  if (found) return found;
  return fallbackToReference ? ref : null;
}

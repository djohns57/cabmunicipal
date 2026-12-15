// Time helpers pinned to America/New_York. Vercel cron runs in UTC, so the
// daily briefing cron fires at 12:00 and 13:00 UTC and only the run that lands
// at 8 AM Eastern proceeds (EDT = UTC-4, EST = UTC-5).
export const EASTERN_TZ = "America/New_York";

function parts(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) map[p.type] = p.value;
  return map;
}

/** Eastern calendar date as YYYY-MM-DD. */
export function easternDate(date: Date): string {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Hour of day (0-23) in Eastern time. */
export function easternHour(date: Date): number {
  return Number(parts(date).hour);
}

/** True when `date` falls in the 8 AM Eastern hour. */
export function isBriefingHour(date: Date, hour = 8): boolean {
  return easternHour(date) === hour;
}

export function formatEastern(date: Date, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN_TZ,
    dateStyle: "medium",
    timeStyle: "short",
    ...opts,
  }).format(date);
}

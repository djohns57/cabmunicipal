// Pure rules for operational problems (tested without a database).
export type OpsSnapshot = {
  now: Date;
  easternHour: number;
  lastMonitorSuccess: Date | null;
  lastAnalyzeSuccess: Date | null;
  briefing: { status: string; errors: string[] } | null;
  exhaustedJobs24h: number;
  anyEarlierBriefing: boolean;
};
export type OpsProblem = { key: string; title: string; message: string };

const HOUR = 3_600_000;

export function opsProblems(s: OpsSnapshot): OpsProblem[] {
  const out: OpsProblem[] = [];
  const age = (d: Date | null) => (d ? (s.now.getTime() - d.getTime()) / HOUR : Infinity);
  if (age(s.lastMonitorSuccess) > 2) {
    out.push({ key: "monitor-stalled", title: "source monitoring stalled", message: `Source monitoring has not completed a run in ${fmt(age(s.lastMonitorSuccess))}. New public notices are not being collected.` });
  }
  // The briefing is due at 8 AM Eastern; check once in the 10-11 AM window, and only
  // after the first briefing has ever been built (no alarm on the day of setup).
  if (s.easternHour >= 10 && s.easternHour < 12 && s.anyEarlierBriefing && s.briefing?.status !== "SENT") {
    const why = !s.briefing ? "it was not built" : s.briefing.status === "VALIDATION_FAILED" ? `it failed validation (${s.briefing.errors.slice(0, 3).join("; ")})` : `its status is ${s.briefing.status.toLowerCase()}${s.briefing.errors.length ? ` (${s.briefing.errors[0]})` : ""}`;
    out.push({ key: "briefing-not-sent", title: "today's briefing was not sent", message: `Today's 8 AM briefing was not sent: ${why}.` });
  }
  if (s.exhaustedJobs24h >= 5) {
    out.push({ key: "jobs-failing", title: "repeated job failures", message: `${s.exhaustedJobs24h} processing jobs failed three times in the last 24 hours.` });
  }
  return out;
}

function fmt(h: number) {
  return Number.isFinite(h) ? `${Math.round(h)} hours` : "ever";
}

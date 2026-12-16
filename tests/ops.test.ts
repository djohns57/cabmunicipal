import { describe, expect, it } from "vitest";
import { opsProblems, type OpsSnapshot } from "@/lib/ops/rules";

const now = new Date("2026-12-16T16:00:00Z"); // 11 AM Eastern
const base = (o: Partial<OpsSnapshot> = {}): OpsSnapshot => ({
  now, easternHour: 11, lastMonitorSuccess: new Date(now.getTime() - 20 * 60_000), lastAnalyzeSuccess: new Date(now.getTime() - 3_600_000),
  briefing: { status: "SENT", errors: [] }, exhaustedJobs24h: 0, anyEarlierBriefing: true, ...o,
});

describe("ops rules", () => {
  it("is quiet when healthy", () => expect(opsProblems(base())).toEqual([]));
  it("flags a stalled monitor and a missing briefing", () => {
    const keys = opsProblems(base({ lastMonitorSuccess: new Date(now.getTime() - 5 * 3_600_000), briefing: { status: "VALIDATION_FAILED", errors: ["No source link: x"] } })).map((p) => p.key);
    expect(keys).toEqual(["monitor-stalled", "briefing-not-sent"]);
  });
  it("does not flag the briefing before 10 AM Eastern", () => {
    expect(opsProblems(base({ easternHour: 9, briefing: null }))).toEqual([]);
  });
  it("stays quiet on setup day, in the evening, and when analysis is merely idle", () => {
    expect(opsProblems(base({ anyEarlierBriefing: false, briefing: null }))).toEqual([]);
    expect(opsProblems(base({ easternHour: 22, briefing: null }))).toEqual([]);
    expect(opsProblems(base({ lastAnalyzeSuccess: new Date(now.getTime() - 12 * 3_600_000) }))).toEqual([]);
  });
  it("flags repeated job failures", () => {
    expect(opsProblems(base({ exhaustedJobs24h: 5 })).map((p) => p.key)).toEqual(["jobs-failing"]);
  });
});

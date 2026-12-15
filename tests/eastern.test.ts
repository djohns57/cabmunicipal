import { describe, expect, it } from "vitest";
import { easternDate, easternHour, isBriefingHour } from "@/lib/time/eastern";

describe("Eastern time helpers (briefing schedule)", () => {
  it("summer (EDT, UTC-4): 12:00 UTC is 8 AM, 13:00 UTC is not", () => {
    expect(isBriefingHour(new Date("2026-07-15T12:00:00Z"))).toBe(true);
    expect(isBriefingHour(new Date("2026-07-15T13:00:00Z"))).toBe(false);
  });

  it("winter (EST, UTC-5): 13:00 UTC is 8 AM, 12:00 UTC is not", () => {
    expect(isBriefingHour(new Date("2026-12-16T13:00:00Z"))).toBe(true);
    expect(isBriefingHour(new Date("2026-12-16T12:00:00Z"))).toBe(false);
  });

  it("exactly one of the two daily cron runs fires on DST change days", () => {
    for (const day of ["2026-03-08", "2026-11-01", "2027-03-14", "2027-11-07"]) {
      const runs = ["12:00", "13:00"].map((t) => isBriefingHour(new Date(`${day}T${t}:00Z`)));
      expect(runs.filter(Boolean)).toHaveLength(1);
    }
  });

  it("uses the Eastern calendar date, not the UTC date", () => {
    expect(easternDate(new Date("2026-12-16T03:30:00Z"))).toBe("2026-12-15");
    expect(easternHour(new Date("2026-12-16T03:30:00Z"))).toBe(22);
  });
});

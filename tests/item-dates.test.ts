import { describe, expect, it } from "vitest";
import { itemDates } from "@/lib/time/item-dates";
import { composeBriefing } from "@/lib/briefing/compose";

describe("itemDates", () => {
  it("shows meeting and published dates in Eastern time", () => {
    expect(itemDates({ meetingAt: new Date("2026-12-21T23:00:00Z"), publishedAt: new Date("2026-12-09T03:00:00Z") }))
      .toBe("Meeting Dec 21, 2026 · Published Dec 8, 2026");
  });
  it("falls back to the date found", () => {
    expect(itemDates({ foundAt: new Date("2026-12-18T15:00:00Z") })).toBe("Found Dec 18, 2026");
    expect(itemDates({})).toBe("");
  });
  it("appears in the briefing email", () => {
    const b = composeBriefing({
      date: "2026-12-19", appUrl: "https://example.test", upcoming: [], sources: [{ name: "S", status: "MONITORED", lastSuccessAt: null, note: null }],
      items: [{ id: "1", headline: "H", priority: "HIGH", category: "COUNTY_COMMISSION", evidenceType: "CONFIRMED_FACT", whatHappened: "W", quote: null, whyItMatters: "Y", sourceTitle: "T", sourceUrl: "https://example.test/d", dates: "Published Dec 8, 2026", isTest: false }],
    });
    expect(b.html).toContain("Published Dec 8, 2026");
    expect(b.text).toContain("(Published Dec 8, 2026)");
  });
});

import { describe, expect, it } from "vitest";
import { composeBriefing, validateBriefing, type BriefingEntry, type BriefingInput } from "@/lib/briefing/compose";

// Synthetic test input only; never stored or sent.
const entry = (over: Partial<BriefingEntry> = {}): BriefingEntry => ({
  id: "i1", headline: "Hearing set <on> rezoning", priority: "HIGH", category: "ZONING_LAND_USE", evidenceType: "OFFICIAL_PROPOSAL",
  whatHappened: "A hearing is scheduled.", quote: "public hearing on January 20", whyItMatters: "Could change land use.",
  sourceTitle: "Notice", sourceUrl: "https://example.gov/n.pdf", isTest: false, ...over,
});
const input = (over: Partial<BriefingInput> = {}): BriefingInput => ({
  date: "2026-12-16", appUrl: "https://app.example", items: [entry()], upcoming: [],
  sources: [{ name: "News", status: "MONITORED", lastSuccessAt: new Date(), note: null }, { name: "Agendas", status: "FAILING", lastSuccessAt: null, note: "Blocked by Cloudflare" }],
  ...over,
});

describe("briefing validation", () => {
  it("passes a well-formed briefing", () => expect(validateBriefing(input())).toEqual([]));
  it("blocks test records, missing sources, duplicates and missing health", () => {
    const errs = validateBriefing(input({ items: [entry({ isTest: true }), entry({ sourceUrl: null })], sources: [] }));
    expect(errs.join("|")).toMatch(/Test record/);
    expect(errs.join("|")).toMatch(/No source link/);
    expect(errs.join("|")).toMatch(/Duplicate/);
    expect(errs.join("|")).toMatch(/Source health/);
  });
});

describe("briefing composition", () => {
  it("labels AI analysis, escapes HTML, links sources and reports coverage", () => {
    const b = composeBriefing(input());
    expect(b.subject).toContain("Wednesday, December 16, 2026");
    expect(b.subject).toContain("1 priority");
    expect(b.html).toContain("Hearing set &lt;on&gt; rezoning");
    expect(b.html).toContain("AI analysis:");
    expect(b.html).toContain("https://example.gov/n.pdf");
    expect(b.text).toContain("1 of 2 sources checked successfully");
    expect(b.text).toContain("Agendas: failing — Blocked by Cloudflare");
  });
  it("says so plainly when nothing is new", () => {
    const b = composeBriefing(input({ items: [] }));
    expect(b.subject).toContain("no new developments");
    expect(b.text).toContain("No new developments were found");
  });
});

describe("briefing notices", () => {
  it("puts system notices first in both versions", () => {
    const b = composeBriefing(input({ notices: ["Reconnect Gmail soon"] }));
    expect(b.text.indexOf("NOTICE: Reconnect Gmail soon")).toBeLessThan(b.text.indexOf("PRIORITY"));
    expect(b.html).toContain("Reconnect Gmail soon");
  });
});

describe("briefing meetings", () => {
  it("lists newly posted meeting recordings and validates their dates", () => {
    const meetings = [{ date: "2026-12-14", body: "Harrisburg Town Council", title: "Town Council Meeting <Dec 14>", url: "https://app.example/meetings/m1" }];
    const b = composeBriefing(input({ meetings }));
    expect(b.text).toContain("MEETING RECORDINGS POSTED");
    expect(b.html).toContain("Town Council Meeting &lt;Dec 14&gt;");
    expect(validateBriefing(input({ meetings }))).toEqual([]);
    expect(validateBriefing(input({ meetings: [{ ...meetings[0], date: "Dec 14" }] }))).toHaveLength(1);
  });
});

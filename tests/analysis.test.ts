import { describe, expect, it } from "vitest";
import { AnalysisResult, type AnalysisItem } from "@/lib/analysis/schema";
import { addedLines, parseEasternDate, quoteIsInSource, validateItem } from "@/lib/analysis/validate";

// Synthetic test input only; never stored.
const SOURCE = `NOTICE OF PUBLIC HEARING
The Board of Commissioners will hold a public hearing on January 20, 2027 at 6:30 p.m.
regarding a request to rezone 12.4 acres on Example Road from AO to LDR.`;

const base: AnalysisItem = {
  headline: "Hearing set on rezoning request",
  category: "ZONING_LAND_USE",
  secondaryCategories: ["PUBLIC_HEARINGS", "NOT_A_CATEGORY", "ZONING_LAND_USE"],
  priority: "CRITICAL",
  confidence: "HIGH",
  evidenceType: "OFFICIAL_PROPOSAL",
  whatHappened: "A hearing is scheduled.",
  supportingQuote: "a request to rezone 12.4 acres on Example Road from AO to LDR",
  whyItMatters: "x",
  implications: null,
  eventDate: "2027-01-20T18:30",
  nextMilestone: null,
  nextMilestoneDate: "January 20",
  currentStatus: null,
  areas: ["cabarrus-county"],
  entities: { people: [], organizations: [], places: [], parcelsOrCases: [] },
};

describe("quote verification", () => {
  it("accepts verbatim quotes across line breaks and case", () => {
    expect(quoteIsInSource("6:30 p.m. Regarding a request to rezone", SOURCE)).toBe(true);
  });
  it("rejects paraphrases and trivially short quotes", () => {
    expect(quoteIsInSource("a request to rezone 12 acres", SOURCE)).toBe(false);
    expect(quoteIsInSource("hearing", SOURCE)).toBe(false);
  });
});

describe("validateItem", () => {
  it("keeps verified items and cleans categories and dates", () => {
    const v = validateItem(base, SOURCE);
    expect(v.quoteVerified).toBe(true);
    expect(v.evidenceType).toBe("OFFICIAL_PROPOSAL");
    expect(v.secondaryCategories).toEqual(["PUBLIC_HEARINGS"]);
    expect(v.nextMilestoneDate).toBeNull();
    expect(v.notes.join(" ")).toMatch(/nextMilestoneDate/);
  });
  it("downgrades an unverifiable quote to unverified, low confidence, not critical", () => {
    const v = validateItem({ ...base, supportingQuote: "The board approved the rezoning unanimously." }, SOURCE);
    expect(v).toMatchObject({ quoteVerified: false, evidenceType: "UNVERIFIED", confidence: "LOW", priority: "HIGH" });
  });
});

describe("parseEasternDate", () => {
  it("interprets wall time in America/New_York across DST", () => {
    expect(parseEasternDate("2027-01-20T18:30")?.toISOString()).toBe("2027-01-20T23:30:00.000Z");
    expect(parseEasternDate("2027-07-04T09:00")?.toISOString()).toBe("2027-07-04T13:00:00.000Z");
    expect(parseEasternDate("2027-01-20")?.toISOString()).toBe("2027-01-20T17:00:00.000Z");
    expect(parseEasternDate("soon")).toBeNull();
  });
});

describe("addedLines", () => {
  it("returns only new lines", () => {
    expect(addedLines("a\nb\nc", "a\nb\nnew line\nc")).toBe("new line");
    expect(addedLines("a\nb", "a")).toBe("");
  });
});

describe("AnalysisResult schema", () => {
  it("accepts a well-formed result and rejects unknown areas", () => {
    expect(AnalysisResult.safeParse({ relevant: true, relevanceRationale: "r", items: [{ ...base, nextMilestoneDate: null }] }).success).toBe(true);
    expect(AnalysisResult.safeParse({ relevant: true, relevanceRationale: "r", items: [{ ...base, areas: ["mars"] }] }).success).toBe(false);
  });
});

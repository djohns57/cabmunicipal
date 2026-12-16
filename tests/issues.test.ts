import { describe, expect, it } from "vitest";
import { candidateScore, formatReference, identifiers, isTrackable, referencePrefix } from "@/lib/issues/match";

describe("issue matching helpers", () => {
  it("tracks proposals and high-priority items in tracked categories only", () => {
    expect(isTrackable({ category: "ZONING_LAND_USE", priority: "ROUTINE", evidenceType: "OFFICIAL_PROPOSAL" })).toBe(true);
    expect(isTrackable({ category: "ADMINISTRATION", priority: "HIGH", evidenceType: "CONFIRMED_FACT" })).toBe(false);
    expect(isTrackable({ category: "DEVELOPMENT", priority: "HIGH", evidenceType: "UNVERIFIED" })).toBe(false);
  });
  it("finds case and parcel identifiers", () => {
    expect([...identifiers("Case RZON2026-00012 for PIN 5528-12-3456")]).toEqual(["RZON2026-00012", "5528-12-3456"]);
  });
  it("ranks shared identifiers above word overlap", () => {
    const item = "Hearing on rezoning case RZON2026-00012 on Example Road";
    expect(candidateScore(item, "RZON2026-00012 rezoning")).toBeGreaterThan(candidateScore(item, "Example Road widening project"));
    expect(candidateScore(item, "Unrelated budget amendment")).toBeLessThan(0.08);
  });
  it("formats references by area", () => {
    expect(formatReference(referencePrefix("harrisburg"), 2026, 7)).toBe("HBG-2026-0007");
    expect(referencePrefix("cabarrus-county")).toBe("CAB");
  });
});

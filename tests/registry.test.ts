import { describe, expect, it } from "vitest";
import { AREAS, ORGANIZATIONS, SOURCES } from "../prisma/registry";

describe("initial source registry", () => {
  it("has unique slugs", () => {
    expect(new Set(SOURCES.map((s) => s.slug)).size).toBe(SOURCES.length);
  });
  it("uses official https URLs on the two government domains", () => {
    for (const s of SOURCES) {
      const u = new URL(s.url);
      expect(u.protocol).toBe("https:");
      expect(["www.harrisburgnc.gov", "www.cabarruscounty.us"]).toContain(u.host);
    }
  });
  it("references only known organizations and areas", () => {
    const orgs = new Set(ORGANIZATIONS.map((o) => o.slug));
    const areas = new Set(AREAS.map((a) => a.slug));
    for (const s of SOURCES) {
      expect(orgs.has(s.org)).toBe(true);
      for (const a of s.areas) expect(areas.has(a)).toBe(true);
    }
  });
  it("includes all eight sources named in the directive", () => {
    expect(SOURCES).toHaveLength(8);
  });
});

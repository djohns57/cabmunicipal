import { describe, expect, it } from "vitest";
import { AREAS, ORGANIZATIONS, SOURCES } from "../prisma/registry";

describe("source registry", () => {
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
    const urls = SOURCES.map((s) => s.url);
    for (const path of ["harrisburgnc.gov/", "/129/Agendas-Minutes", "/680/Releases-and-Statements", "/471/Town-Council-Meeting-Videos", "/Commissioner-Meetings", "/Public-Notices", "/Departments/Planning", "/CabCoALERT"]) {
      expect(urls.some((u) => u.endsWith(path))).toBe(true);
    }
  });
  it("gives every source an adapter and recorded access notes", async () => {
    const { ADAPTERS } = await import("@/lib/sources/adapters");
    for (const s of SOURCES) {
      expect(s.adapterKey && ADAPTERS[s.adapterKey]).toBeTruthy();
      expect(s.accessNotes.length).toBeGreaterThan(20);
    }
  });
});

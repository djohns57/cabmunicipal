import { describe, expect, it } from "vitest";
import { parseLinkList, statedDate } from "@/lib/sources/adapters/link-list";
import { kindFor, toItems } from "@/lib/sources/adapters/civicclerk";
import { bodyLabel } from "@/lib/meetings/labels";
import { composeBriefing, sectionFor, type BriefingEntry } from "@/lib/briefing/compose";
import { referencePrefix } from "@/lib/issues/match";

describe("dates stated in town file names", () => {
  it("reads the formats the towns use", () => {
    expect(statedDate("Agenda December 8, 2026.pdf")).toEqual({ date: "2026-12-08", day: true });
    expect(statedDate("Agenda Packet for Dec. 8, 2026.pdf")?.date).toBe("2026-12-08");
    expect(statedDate("2026-01-13 Minutes.pdf")?.date).toBe("2026-01-13");
    expect(statedDate("Agenda Book 11.10.2026.pdf")?.date).toBe("2026-11-10");
    expect(statedDate("PZ Agenda 10-26-2026-Website.pdf")?.date).toBe("2026-10-26");
    expect(statedDate("Minutes 8.12.24.pdf")?.date).toBe("2024-08-12");
    expect(statedDate("Agenda Book October 13th, 2026.pdf")?.date).toBe("2026-10-13");
    expect(statedDate("2024 June 24 Minutes.pdf")?.date).toBe("2024-06-24");
    expect(statedDate("January 2026 Minutes.pdf")).toEqual({ date: "2026-01-01", day: false });
    expect(statedDate("Public Records Request Policy.pdf")).toBeNull();
  });
});

describe("sectioned document page (Midland)", () => {
  const html = `<h1>Archives</h1>
<H3><a href="javascript:documentCenterShow(291)">Town Council Agendas &amp; Agenda Packets</a></H3>
<a href="https://www.midlandnc.us/Agenda 2026-12-08.pdf?t=2026">Agenda 2026-12-08.pdf</a>
<a href="https://www.midlandnc.us/Agenda Book December 8th, 2026.pdf?t=1">Agenda Book December 8th, 2026.pdf</a>
<a href="https://www.midlandnc.us/Agenda 2025-01-14.pdf">Agenda 2025-01-14.pdf</a>
<h2>&nbsp;</h2>
<H3><a href="javascript:documentCenterShow(610)">Town Council Minutes</a></H3>
<a href="https://www.midlandnc.us/2026-11-10 Minutes - Signed.pdf?t=5">2026-11-10 Minutes - Signed.pdf</a>
<H3><a href="javascript:documentCenterShow(1426)">Ordinances</a></H3>
<a href="https://www.midlandnc.us/2026-11-10 Ordinance.pdf">2026-11-10 Ordinance.pdf</a>`;
  it("takes the body and kind from the heading, drops packets, old files and unlisted sections", () => {
    const items = parseLinkList(html, "https://www.midlandnc.us/departments/government_documents/town_archives.php", {
      linkPattern: "\\.pdf", kind: "AGENDA", excludePattern: "agenda book", since: "2026-08-29", dropParams: ["t"],
      sections: [
        { heading: "^Town Council Agendas", kind: "AGENDA", body: "TOWN_COUNCIL", label: "Midland Town Council" },
        { heading: "^Town Council Minutes", kind: "MINUTES", body: "TOWN_COUNCIL", label: "Midland Town Council" },
      ],
    });
    expect(items.map((i) => [i.kind, i.meeting?.date, i.url])).toEqual([
      ["AGENDA", "2026-12-08", "https://www.midlandnc.us/Agenda%202026-12-08.pdf"],
      ["MINUTES", "2026-11-10", "https://www.midlandnc.us/2026-11-10%20Minutes%20-%20Signed.pdf"],
    ]);
    expect(items[0].title).toBe("Midland Town Council (2026-12-08): Agenda 2026-12-08.pdf");
  });
});

describe("Mount Pleasant list page", () => {
  it("links agendas and minutes to the dated meeting", () => {
    const html = `<a href="/LinkClick.aspx?fileticket=9mXia1qjzRU%3d&portalid=0">Agenda December 8, 2026.pdf</a>
<a href="/LinkClick.aspx?fileticket=tqQKbOJ8TsY%3d&portalid=0">Agenda Packet for Dec. 8, 2026.pdf</a>
<a href="/LinkClick.aspx?fileticket=abc&portalid=0">November 10, 2026 Minutes.pdf</a>`;
    const items = parseLinkList(html, "https://mtpleasantnc.gov/Government/Board-of-Commissioners/Agenda-Minutes", {
      linkPattern: "LinkClick\\.aspx\\?fileticket=", kind: "AGENDA", kindRules: [{ pattern: "minute", kind: "MINUTES" }],
      excludePattern: "packet", meetingBody: "TOWN_COUNCIL", meetingLabel: "Mount Pleasant Board of Commissioners", since: "2026-08-29",
    });
    expect(items.map((i) => [i.kind, i.meeting?.date])).toEqual([["AGENDA", "2026-12-08"], ["MINUTES", "2026-11-10"]]);
    expect(bodyLabel("TOWN_COUNCIL", "town-of-mount-pleasant")).toBe("Mount Pleasant Board of Commissioners");
  });
});

describe("Kannapolis CivicClerk", () => {
  it("keeps agenda packets only when the source says so, and maps its categories", () => {
    expect(kindFor("Agenda Packet")).toBeNull();
    expect(kindFor("Agenda Packet", true)).toBe("AGENDA");
    const items = toItems(
      [{ id: 1, eventName: "City Council Meeting", startDateTime: "2026-12-14T18:00:00Z", categoryName: "City Council", publishedFiles: [{ fileId: 9, type: "Agenda Packet", name: "Agenda Packet" }] }],
      "https://kannapolisnc.api.civicclerk.com/v1",
      { includePackets: true, categories: { "City Council": "CITY_COUNCIL" }, labelPrefix: "Kannapolis" },
    );
    expect(items[0].meeting).toEqual({ body: "CITY_COUNCIL", date: "2026-12-14", title: "Kannapolis City Council Meeting" });
    expect(bodyLabel("CITY_COUNCIL", "city-of-kannapolis")).toBe("Kannapolis City Council");
    expect(bodyLabel("CITY_COUNCIL")).toBe("Concord City Council");
    expect(referencePrefix("kannapolis")).toBe("KAN");
  });
});

describe("briefing sections for other cities", () => {
  const e = (id: string, jurisdiction?: string): BriefingEntry => ({
    id, headline: `Item ${id}`, priority: "HIGH", category: "CITY_COUNCIL", evidenceType: "CONFIRMED_FACT", whatHappened: "x", quote: null,
    whyItMatters: "y", sourceTitle: "s", sourceUrl: "https://example.gov/a.pdf", jurisdiction, isTest: false,
  });
  it("gives each city its own section after Harrisburg and the county", () => {
    expect(sectionFor(e("1"))).toBe("priority");
    expect(sectionFor(e("2", "City of Concord"))).toBe("concord");
    expect(sectionFor(e("3", "Town of Mount Pleasant"))).toBe("city:town-of-mount-pleasant");
    const { text } = composeBriefing({ date: "2026-12-28", appUrl: "https://x", items: [e("1"), e("2", "City of Concord"), e("3", "City of Kannapolis")], upcoming: [], sources: [{ name: "s", status: "MONITORED", lastSuccessAt: null, note: null }] });
    const a = text.indexOf("PRIORITY DEVELOPMENTS"), b = text.indexOf("CITY OF CONCORD"), c = text.indexOf("CITY OF KANNAPOLIS");
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });
});

import { describe, expect, it } from "vitest";
import { councilTableItems, pzFiles, pzMeetings, usDate } from "@/lib/sources/adapters/concord";
import { touchesHarrisburgOrCounty } from "@/lib/briefing/run-helpers";

const BASE = "https://concordnc.gov/Government/Documents-Resources/Council-Agenda";
// Shape of the Council Agenda table as served 2026-12-22.
const TABLE = `<table><thead><tr><th>Meeting Type</th><th>Meeting Date</th><th>Meeting Agenda</th><th>Agenda Packet</th><th>Sewer Allocation Packet</th><th>Meeting Minutes</th><th></th></tr></thead><tbody>
<tr><td> Work Session </td><td> 12-15-2026 </td><td> </td><td></td><td> <a href="/Portals/0/Concord/Departments/Clerk/Council Agenda/69991/December 2026 Preliminary Sewer Allocation Packet.pdf?ver=0_v">December 2026 Preliminary Sewer Allocation Packet.pdf</a></td><td></td><td></td></tr>
<tr><td> Regular Meeting </td><td> 12-10-2026 </td><td><a href="/Portals/0/Concord/Departments/Clerk/Council Agenda/70055/12-10-2026- Agenda1.pdf?ver=Mpv">12-10-2026- Agenda1.pdf</a></td><td><a href="/Portals/0/Concord/Departments/Clerk/Council Agenda/70055/2026-12-101.pdf?ver=rg6">2026-12-101.pdf</a></td><td></td><td><a href="/Portals/0/Concord/Departments/Clerk/Council Minutes/70055/12-10-2026- Agenda- ACTION.pdf?ver=m3O">12-10-2026- Agenda- ACTION.pdf</a></td><td></td></tr>
<tr><td> Regular Meeting </td><td> 1-8-2026 </td><td><a href="/x/old.pdf">old.pdf</a></td><td></td><td></td><td></td><td></td></tr>
</tbody></table>`;

describe("Concord council table", () => {
  it("reads agendas and minutes (not packets), dated and linked to Council meetings", () => {
    const items = councilTableItems(TABLE, BASE, "2026-09-01");
    expect(items.map((i) => [i.kind, i.meeting?.date])).toEqual([["AGENDA", "2026-12-10"], ["MINUTES", "2026-12-10"]]);
    expect(items[0].url).toBe("https://concordnc.gov/Portals/0/Concord/Departments/Clerk/Council%20Agenda/70055/12-10-2026-%20Agenda1.pdf");
    expect(items[0].meeting?.body).toBe("CITY_COUNCIL");
    expect(items[1].title).toContain("Concord City Council Regular Meeting (2026-12-10)");
  });
  it("parses US dates", () => {
    expect(usDate("1-8-2026")).toBe("2026-01-08");
  });
});

describe("Concord Planning & Zoning", () => {
  const LIST = `<table><tr><th>Year</th></tr><tr><td><p>2026</p></td><td><p><a href="https://apps.concordnc.gov/legacy/PlanningWeb/CaseManager/Meetings/PZ/2026-12-15/MeetingDetails.html">Planning &amp; Zoning Commission</a></p></td><td><p>2026-12-15</p></td><td>06:00 PM</td><td>City Hall</td><td><p>Regular Meeting</p></td></tr></table>`;
  it("lists meeting pages", () => {
    expect(pzMeetings(LIST, "https://apps.concordnc.gov/legacy/PlanningWeb/CaseManager/Meetings/PZ/Meetings-PZ.html")).toEqual([
      { date: "2026-12-15", url: "https://apps.concordnc.gov/legacy/PlanningWeb/CaseManager/Meetings/PZ/2026-12-15/MeetingDetails.html", subject: "Regular Meeting" },
    ]);
  });
  it("keeps the agenda file and skips case pages and staff reports", () => {
    const page = `<a href="../../../Cases/Z(CD)-10-26/CaseDetails.html">Z(CD)-10-26</a><a href="Z(CD)-21-25 FINAL Staff Report 11.13.26.pdf">Z(CD)-21-25 FINAL Staff Report 11.13.26.pdf</a><a href="FULL Agenda_PZ_2026-12-15 REVISED.pdf">FULL Agenda_PZ_2026-12-15 REVISED.pdf</a>`;
    const items = pzFiles(page, "https://apps.concordnc.gov/legacy/PlanningWeb/CaseManager/Meetings/PZ/2026-12-15/MeetingDetails.html", "2026-12-15");
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("AGENDA");
    expect(items[0].meeting?.body).toBe("PLANNING_BOARD");
  });
});

describe("Concord briefing filter", () => {
  it("keeps items tagged or naming Harrisburg or the county", () => {
    expect(touchesHarrisburgOrCounty({ areas: [{ area: { slug: "concord" } }], headline: "Sewer allocation near the Harrisburg line", whatHappened: "" })).toBe(true);
    expect(touchesHarrisburgOrCounty({ areas: [{ area: { slug: "concord" } }], headline: "Downtown parking deck", whatHappened: "Council approved a contract." })).toBe(false);
  });
});

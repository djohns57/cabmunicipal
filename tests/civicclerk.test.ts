import { describe, expect, it } from "vitest";
import { bodyFor, eventDate, fileUrl, kindFor, toItems, type CivicClerkEvent } from "@/lib/sources/adapters/civicclerk";

const API = "https://example.api.civicclerk.com/v1";

describe("civicclerk adapter", () => {
  it("maps categories and file types", () => {
    expect(bodyFor("Town Council")).toBe("TOWN_COUNCIL");
    expect(bodyFor("Planning and Zoning")).toBe("PLANNING_BOARD");
    expect(bodyFor("Board of Adjustment")).toBe("BOARD_OF_ADJUSTMENT");
    expect(bodyFor("Parks and Recreation Board")).toBe("OTHER");
    expect(kindFor("Agenda")).toBe("AGENDA");
    expect(kindFor("Minutes")).toBe("MINUTES");
    expect(kindFor("Agenda Packet")).toBeNull();
  });

  it("reads the meeting date from the local start time", () => {
    expect(eventDate({ startDateTime: "2026-12-14T19:00:00Z" })).toBe("2026-12-14");
    expect(eventDate({ startDateTime: "" })).toBeNull();
  });

  it("turns published agenda files into meeting-linked items and skips packets", () => {
    const events: CivicClerkEvent[] = [
      { id: 1, eventName: "Council Meeting", startDateTime: "2030-01-05T18:00:00Z", categoryName: "Town Council",
        publishedFiles: [
          { fileId: 10, type: "Agenda", name: "Council Agenda", publishOn: "2030-01-01T12:00:00Z" },
          { fileId: 11, type: "Agenda Packet", name: "Council Packet" },
        ] },
      { id: 2, eventName: "Zoning", startDateTime: "2030-01-06T18:00:00Z", categoryName: "Planning and Zoning", publishedFiles: [] },
    ];
    const items = toItems(events, API);
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe(fileUrl(API, 10));
    expect(items[0].url).toContain("GetMeetingFileStream(fileId=10,plainText=false)");
    expect(items[0].kind).toBe("AGENDA");
    expect(items[0].meeting).toEqual({ body: "TOWN_COUNCIL", date: "2030-01-05", title: "Council Meeting" });
  });
});

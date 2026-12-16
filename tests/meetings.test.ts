import { describe, expect, it } from "vitest";
import { datesInTitle, meetingDate } from "@/lib/meetings/dates";
import { parseCablecastShows } from "@/lib/sources/adapters/cablecast";
import { parseFeedItems } from "@/lib/sources/adapters/rss";

describe("meeting dates from titles", () => {
  it("reads the county's compact formats", () => {
    expect(datesInTitle("boe ws 12072026 subs")).toEqual(["2026-12-07"]);
    expect(datesInTitle("comm261116")).toEqual(["2026-11-16"]); // yymmdd
    expect(datesInTitle("boe bm 110926. subs")).toEqual(["2026-11-09"]); // mmddyy
    expect(datesInTitle("comm260921_SPECIAL")).toEqual(["2026-09-21"]);
  });
  it("reads written dates", () => {
    expect(datesInTitle("Town Council Regular Meeting - December 8, 2026")).toEqual(["2026-12-08"]);
    expect(datesInTitle("Council Meeting 12/8/2026")).toEqual(["2026-12-08"]);
    expect(datesInTitle("Planning Board 2026-11-17")).toEqual(["2026-11-17"]);
  });
  it("rejects impossible dates and far-off matches", () => {
    expect(datesInTitle("Item 13/45/2026")).toEqual([]);
    expect(meetingDate("Budget 2019-01-01 recap", new Date("2026-12-08T15:00:00Z"))).toBeNull();
    expect(meetingDate("no date here", new Date("2026-12-08T15:00:00Z"), true)).toBe("2026-12-08");
  });
});

describe("Cablecast shows", () => {
  const rules = [
    { id: 20, body: "COUNTY_COMMISSION" as const, label: "Board of Commissioners" },
    { id: 24, body: "SCHOOL_BOARD" as const, label: "Board of Education" },
  ];
  const listing = {
    shows: [
      { id: 2277, title: "boe ws 12072026 subs", eventDate: "2026-12-08T00:00:00", category: 24, vods: [878], hasCaptions: false },
      { id: 2272, title: "comm261116", eventDate: "2026-11-16T18:30:00", category: 20, vods: [], hasCaptions: true },
      { id: 9, title: "Parks promo", eventDate: "2026-11-01T00:00:00", category: 3, vods: [] },
    ],
    vods: [{ id: 878, url: "https://reflect-cabarrus.cablecast.tv/store-4/2277/vod.mp4", isWatchable: true }],
  };
  it("keeps configured categories and links meetings by title date", () => {
    const items = parseCablecastShows(listing, "https://x.cablecast.tv/CablecastAPI/v1", rules, new Date("2026-12-16T00:00:00Z"));
    expect(items).toHaveLength(2);
    expect(items[0].url).toBe("https://x.cablecast.tv/CablecastAPI/v1/shows/2277");
    expect(items[0].meeting).toMatchObject({ body: "SCHOOL_BOARD", date: "2026-12-07", videoUrl: listing.vods[0].url });
    expect(items[1].meeting).toMatchObject({ body: "COUNTY_COMMISSION", date: "2026-11-16" });
    expect(items[1].meeting?.videoUrl).toBeUndefined();
    expect(items[1].inline?.body).toContain("Video on demand: not published");
  });
  it("does not record future shows as meetings", () => {
    const items = parseCablecastShows(listing, "https://x/", rules, new Date("2026-11-01T00:00:00Z"));
    expect(items.every((i) => !i.meeting)).toBe(true);
  });
});

describe("Atom feeds (YouTube)", () => {
  const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
  <entry><id>yt:video:a</id><title>Town Council Meeting - December 8, 2026</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=abc"/><published>2026-12-09T14:00:00+00:00</published>
    <media:group><media:description>Regular meeting &lt;b&gt;agenda&lt;/b&gt;</media:description></media:group></entry>
  <entry><id>yt:video:b</id><title>Holiday parade highlights</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=def"/><published>2026-12-05T14:00:00+00:00</published></entry>
</feed>`;
  it("parses entries and links matching meetings", () => {
    const items = parseFeedItems(atom, "https://www.youtube.com/feeds/videos.xml", { kind: "VIDEO", meetingBody: "TOWN_COUNCIL", meetingPattern: /council/i });
    expect(items).toHaveLength(2);
    expect(items[0].url).toBe("https://www.youtube.com/watch?v=abc");
    expect(items[0].meeting).toMatchObject({ body: "TOWN_COUNCIL", date: "2026-12-08", videoUrl: "https://www.youtube.com/watch?v=abc" });
    expect(items[0].inline?.body).not.toContain("<b>");
    expect(items[1].meeting).toBeUndefined();
  });
});

describe("YouTube Data API uploads", () => {
  it("maps uploads to videos and links council meetings", async () => {
    const { parsePlaylist, uploadsPlaylist } = await import("@/lib/sources/adapters/youtube");
    expect(uploadsPlaylist("UCllL871fs62DOe46YTXER5A")).toBe("UUllL871fs62DOe46YTXER5A");
    expect(() => uploadsPlaylist("nope")).toThrow();
    const items = parsePlaylist(
      {
        items: [
          { snippet: { title: "Town Council Meeting December 8, 2026", description: "<script>x</script>" }, contentDetails: { videoId: "abc", videoPublishedAt: "2026-12-09T14:00:00Z" } },
          { snippet: { title: "Private video" }, contentDetails: { videoId: "zzz" } },
          { snippet: { title: "Parade" }, contentDetails: { videoId: "def", videoPublishedAt: "2026-12-05T14:00:00Z" } },
        ],
      },
      { meetingBody: "TOWN_COUNCIL", meetingPattern: /council/i },
    );
    expect(items.map((i) => i.url)).toEqual(["https://www.youtube.com/watch?v=abc", "https://www.youtube.com/watch?v=def"]);
    expect(items[0].meeting).toMatchObject({ date: "2026-12-08", body: "TOWN_COUNCIL" });
    expect(items[0].inline?.body).not.toContain("<script>");
    expect(items[1].meeting).toBeUndefined();
  });
});

describe("Cablecast exclusions and internal titles", () => {
  it("reads the date from the internal title and excludes other counties", () => {
    const rules = [{ id: 20, body: "COUNTY_COMMISSION" as const, label: "Board of Commissioners", exclude: "rowan" }];
    const items = parseCablecastShows(
      {
        shows: [
          { id: 1, cgTitle: "Cabarrus County BOC Regular Meeting", title: "comm261116", eventDate: "2026-11-17T00:00:00", category: 20, vods: [] },
          { id: 2, cgTitle: "Rowan County BOC Meeting", title: "rowan261102", eventDate: "2026-11-03T00:00:00", category: 20, vods: [] },
        ],
      },
      "https://x/",
      rules,
      new Date("2026-12-16T00:00:00Z"),
    );
    expect(items[0].meeting).toMatchObject({ date: "2026-11-16", title: "Cabarrus County BOC Regular Meeting" });
    expect(items[1].meeting).toBeUndefined();
    expect(items[1].notAMeeting).toBe(true);
  });
});

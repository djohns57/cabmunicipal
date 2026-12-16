// Parser and policy tests. Fixtures here are synthetic test inputs, never stored.
import { describe, expect, it } from "vitest";
import { parseLinkList } from "@/lib/sources/adapters/link-list";
import { parseRssItems } from "@/lib/sources/adapters/rss";
import { canonicalUrl } from "@/lib/sources/canonical";
import { htmlToText, sha256 } from "@/lib/sources/extract";
import { PoliteFetcher, SourceAccessError } from "@/lib/sources/fetcher";
import { isDue, monitorSlot, nextMonitoringState } from "@/lib/sources/status";

describe("canonicalUrl", () => {
  it("normalizes host, scheme, fragment, tracking params and query order", () => {
    expect(canonicalUrl("http://Example.GOV/a/b/?z=1&utm_source=x&a=2#top")).toBe("https://example.gov/a/b?a=2&z=1");
  });
  it("resolves relative links", () => {
    expect(canonicalUrl("/files/x.pdf", "https://example.gov/Public-Notices")).toBe("https://example.gov/files/x.pdf");
  });
});

describe("rss parser", () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>
    <item><title>Test item one</title><link>https://example.gov/CivicAlerts.aspx?AID=1</link>
      <pubDate>Mon, 14 Dec 2026 15:00:00 GMT</pubDate><description>&lt;p&gt;Body &amp;amp; more&lt;/p&gt;</description></item>
    <item><title>No link</title></item>
  </channel></rss>`;
  it("returns items with links, dates and inline bodies", () => {
    const items = parseRssItems(xml, "https://example.gov/RSSFeed.aspx", "PRESS_RELEASE");
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe("https://example.gov/CivicAlerts.aspx?AID=1");
    expect(items[0].publishedAt?.toISOString()).toBe("2026-12-14T15:00:00.000Z");
    expect(htmlToText(items[0].inline!.body)).toContain("Body & more");
  });
  it("handles a single-item channel and rejects non-RSS", () => {
    const one = `<rss><channel><item><title>A</title><link>https://e.gov/a</link></item></channel></rss>`;
    expect(parseRssItems(one, "https://e.gov/", "OTHER")).toHaveLength(1);
    expect(() => parseRssItems("<html></html>", "https://e.gov/", "OTHER")).toThrow();
  });
});

describe("link list parser", () => {
  const html = `<main>
    <a href="/files/assets/public/v/1/notices/a.pdf">Notice A</a>
    <a href="/files/assets/public/v/1/notices/a.pdf#page=2">Download</a>
    <a href="/files/assets/public/v/1/notices/meeting-minutes.pdf">View</a>
    <a href="/About">About</a></main>`;
  it("keeps matching links once, with the best title and kind rules", () => {
    const items = parseLinkList(html, "https://e.gov/Public-Notices", {
      linkPattern: "/files/assets/public/.+\\.pdf$",
      kind: "PUBLIC_NOTICE",
      kindRules: [{ pattern: "minutes", kind: "MINUTES" }],
    });
    expect(items.map((i) => [i.title, i.kind])).toEqual([
      ["Notice A", "PUBLIC_NOTICE"],
      ["meeting-minutes.pdf", "MINUTES"],
    ]);
  });
});

describe("htmlToText", () => {
  it("drops scripts and chrome and ignores markup-only changes", () => {
    const a = htmlToText(`<html><body><nav>Menu</nav><main><p>Hello</p><script>x=1</script><p>World</p></main></body></html>`);
    const b = htmlToText(`<html><body><main><p class="y">Hello</p><p>World</p><input type="hidden" value="token2"></main></body></html>`);
    expect(a).toBe("Hello\nWorld");
    expect(sha256(a)).toBe(sha256(b));
  });
});

describe("monitoring state", () => {
  const healthy = { consecutiveFailures: 0, lastSuccessAt: new Date() };
  it("is MONITORED only after success", () => {
    expect(nextMonitoringState("SUCCESS_NO_CHANGE", { consecutiveFailures: 4, lastSuccessAt: null })).toEqual({ status: "MONITORED", consecutiveFailures: 0 });
  });
  it("degrades then fails on repeated transient errors", () => {
    expect(nextMonitoringState("FAILED", healthy).status).toBe("DEGRADED");
    expect(nextMonitoringState("FAILED", { ...healthy, consecutiveFailures: 2 }).status).toBe("FAILING");
  });
  it("fails immediately on access blocks or a source that never worked", () => {
    expect(nextMonitoringState("INACCESSIBLE", healthy).status).toBe("FAILING");
    expect(nextMonitoringState("BLOCKED_BY_ROBOTS", healthy).status).toBe("FAILING");
    expect(nextMonitoringState("FAILED", { consecutiveFailures: 0, lastSuccessAt: null }).status).toBe("FAILING");
  });
  it("schedules by interval and slots by 15 minutes", () => {
    const now = new Date("2026-12-16T13:07:00Z");
    expect(isDue({ lastCheckedAt: null, checkIntervalMinutes: 60 }, now)).toBe(true);
    expect(isDue({ lastCheckedAt: new Date("2026-12-16T12:40:00Z"), checkIntervalMinutes: 30 }, now)).toBe(false);
    expect(isDue({ lastCheckedAt: new Date("2026-12-16T12:36:00Z"), checkIntervalMinutes: 30 }, now)).toBe(true);
    expect(monitorSlot(now)).toBe("2026-12-16T13:00");
  });
});

describe("PoliteFetcher", () => {
  const respond = (status: number, body: string, headers: Record<string, string> = {}) => new Response(body, { status, headers });

  it("reports Cloudflare challenges as INACCESSIBLE and does not retry around them", async () => {
    const calls: string[] = [];
    const f = new PoliteFetcher({
      minDelayMs: 0,
      fetchImpl: async (url) => {
        calls.push(url);
        return respond(403, "<title>Attention Required! | Cloudflare</title>", { server: "cloudflare" });
      },
    });
    const err = await f.get("https://town.example/page").catch((e) => e);
    expect(err).toBeInstanceOf(SourceAccessError);
    expect(err.outcome).toBe("INACCESSIBLE");
    expect(err.message).toMatch(/Cloudflare/);
    expect(calls).toEqual(["https://town.example/robots.txt", "https://town.example/page"]);
  });

  it("honors robots.txt disallow without requesting the page", async () => {
    const calls: string[] = [];
    const f = new PoliteFetcher({
      minDelayMs: 0,
      fetchImpl: async (url) => {
        calls.push(url);
        return url.endsWith("/robots.txt") ? respond(200, "User-agent: *\nDisallow: /secret") : respond(200, "ok");
      },
    });
    await expect(f.get("https://e.gov/secret/x")).rejects.toMatchObject({ outcome: "BLOCKED_BY_ROBOTS" });
    expect((await f.get("https://e.gov/open")).text()).toBe("ok");
    expect(calls).toEqual(["https://e.gov/robots.txt", "https://e.gov/open"]);
  });

  it("spaces requests to the same host", async () => {
    const waits: number[] = [];
    const f = new PoliteFetcher({ minDelayMs: 1000, sleep: async (ms) => void waits.push(ms), fetchImpl: async () => respond(404, "") });
    await f.get("https://e.gov/a").catch(() => {});
    expect(waits.length).toBeGreaterThan(0);
    expect(waits.every((w) => w > 0 && w <= 1000)).toBe(true);
  });
});

describe("PoliteFetcher block reporting", () => {
  it("names Akamai edge blocks and keeps a hint for unknown 403s", async () => {
    const f = new PoliteFetcher({
      minDelayMs: 0,
      fetchImpl: async (url) =>
        url.endsWith("/robots.txt")
          ? new Response("", { status: 404 })
          : url.includes("akamai")
            ? new Response("<h1>Access Denied</h1>Reference #18.abc", { status: 403, headers: { server: "AkamaiGHost" } })
            : new Response("<p>Forbidden by policy</p>", { status: 403, headers: { server: "nginx" } }),
    });
    await expect(f.get("https://akamai.example/x")).rejects.toMatchObject({ outcome: "INACCESSIBLE", message: expect.stringMatching(/Akamai/) });
    await expect(f.get("https://other.example/x")).rejects.toMatchObject({ message: expect.stringMatching(/nginx.*Forbidden by policy/) });
  });
});

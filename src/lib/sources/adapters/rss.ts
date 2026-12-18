// RSS 2.0 and Atom feeds (CivicPlus RSSFeed.aspx, YouTube channel feeds). The
// item description is stored as the document body, so linked pages are not
// fetched. With adapterConfig.meetingBody, items whose title matches
// meetingPattern and names a date are linked to that meeting.
import { XMLParser } from "fast-xml-parser";
import type { DocumentKind, MeetingBody } from "@/generated/prisma/client";
import { meetingDate } from "@/lib/meetings/dates";
import { canonicalUrl } from "../canonical";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  trimValues: true,
  processEntities: true,
  htmlEntities: true,
});

function textOf(v: unknown): string {
  if (v == null) return "";
  if (Array.isArray(v)) return textOf(v[0]);
  if (typeof v === "object" && "#text" in (v as object)) return String((v as { "#text": unknown })["#text"]);
  if (typeof v === "object") return "";
  return String(v);
}

function list<T>(v: T | T[] | undefined): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

function date(v: string): Date | undefined {
  const d = v ? new Date(v) : undefined;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type FeedOptions = { kind: DocumentKind; meetingBody?: MeetingBody; meetingPattern?: RegExp; meetingLabel?: string };

export function parseFeedItems(xml: string, feedUrl: string, opts: FeedOptions | DocumentKind): DiscoveredItem[] {
  const o: FeedOptions = typeof opts === "string" ? { kind: opts } : opts;
  const doc = parser.parse(xml);
  let items: DiscoveredItem[];
  if (doc?.rss?.channel) {
    items = list(doc.rss.channel.item as Record<string, unknown>[]).flatMap((item) => {
      const link = textOf(item.link) || textOf(item.guid);
      const title = textOf(item.title);
      if (!link || !title) return [];
      return [{
        url: canonicalUrl(link, feedUrl),
        title,
        kind: o.kind,
        publishedAt: date(textOf(item.pubDate)),
        inline: { mimeType: "text/html", body: `<h1>${title}</h1>\n${textOf(item.description)}` },
      }];
    });
  } else if (doc?.feed) {
    items = list(doc.feed.entry as Record<string, unknown>[]).flatMap((entry) => {
      const links = list(entry.link as Record<string, string>[] | Record<string, string>);
      const href = (links.find((l) => !l["@rel"] || l["@rel"] === "alternate") ?? links[0])?.["@href"];
      const title = textOf(entry.title);
      if (!href || !title) return [];
      const media = entry["media:group"] as Record<string, unknown> | undefined;
      const description = textOf(media?.["media:description"]) || textOf(entry.summary) || textOf(entry.content);
      const published = date(textOf(entry.published)) ?? date(textOf(entry.updated));
      return [{
        url: canonicalUrl(href, feedUrl),
        title,
        kind: o.kind,
        publishedAt: published,
        // Plain text from the feed, escaped so it cannot inject markup.
        inline: { mimeType: "text/html", body: `<h1>${escapeHtml(title)}</h1>\n<pre>${escapeHtml(description)}</pre>` },
      }];
    });
  } else {
    throw new Error("Not an RSS 2.0 or Atom document");
  }
  if (!o.meetingBody) return items;
  return items.map((item) => {
    if (o.meetingPattern && !o.meetingPattern.test(item.title)) return item;
    const day = meetingDate(item.title, item.publishedAt);
    if (!day) return item;
    return { ...item, meeting: { body: o.meetingBody!, date: day, title: o.meetingLabel ?? item.title, videoUrl: item.kind === "VIDEO" ? item.url : undefined } };
  });
}

/** Back-compatible name used by tests and Phase 2 code. */
export const parseRssItems = parseFeedItems;

export const rssAdapter: SourceAdapter = {
  key: "rss",
  description: "RSS 2.0 or Atom feed; each item is a document, its description the body.",
  async discover({ fetcher, sourceUrl, config }) {
    const feedUrl = str(config, "feedUrl", sourceUrl);
    const res = await fetcher.get(feedUrl, "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8");
    const pattern = typeof config.meetingPattern === "string" ? new RegExp(config.meetingPattern, "i") : undefined;
    let items = parseFeedItems(res.text(), feedUrl, {
      kind: str(config, "kind", "NEWS_ARTICLE") as DocumentKind,
      meetingBody: typeof config.meetingBody === "string" ? (config.meetingBody as MeetingBody) : undefined,
      meetingPattern: pattern,
    });
    // Optional: only items published in the last maxAgeDays (for long catalog feeds).
    if (typeof config.maxAgeDays === "number") {
      const cutoff = Date.now() - config.maxAgeDays * 86_400_000;
      items = items.filter((i) => !i.publishedAt || i.publishedAt.getTime() >= cutoff);
    }
    return { items, httpStatus: res.status };
  },
};

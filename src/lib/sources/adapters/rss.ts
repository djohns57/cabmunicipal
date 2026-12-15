// RSS 2.0 feeds (CivicPlus RSSFeed.aspx and similar). The item description is
// stored as the document body, so linked pages are not fetched.
import { XMLParser } from "fast-xml-parser";
import type { DocumentKind } from "@/generated/prisma/client";
import { canonicalUrl } from "../canonical";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

const parser = new XMLParser({ ignoreAttributes: true, trimValues: true, processEntities: true, htmlEntities: true });

function textOf(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object" && "#text" in (v as object)) return String((v as { "#text": unknown })["#text"]);
  return String(v);
}

export function parseRssItems(xml: string, feedUrl: string, kind: DocumentKind): DiscoveredItem[] {
  const doc = parser.parse(xml);
  const channel = doc?.rss?.channel;
  if (!channel) throw new Error("Not an RSS 2.0 document (no rss/channel)");
  const raw = channel.item == null ? [] : Array.isArray(channel.item) ? channel.item : [channel.item];
  return raw.flatMap((item: Record<string, unknown>) => {
    const link = textOf(item.link) || textOf(item.guid);
    const title = textOf(item.title);
    if (!link || !title) return [];
    const date = textOf(item.pubDate);
    const published = date ? new Date(date) : undefined;
    const description = textOf(item.description);
    return [{
      url: canonicalUrl(link, feedUrl),
      title,
      kind,
      publishedAt: published && !Number.isNaN(published.getTime()) ? published : undefined,
      inline: { mimeType: "text/html", body: `<h1>${title}</h1>\n${description}` },
    }];
  });
}

export const rssAdapter: SourceAdapter = {
  key: "rss",
  description: "RSS 2.0 feed; each item is a document, its description the body.",
  async discover({ fetcher, sourceUrl, config }) {
    const feedUrl = str(config, "feedUrl", sourceUrl);
    const res = await fetcher.get(feedUrl, "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8");
    return { items: parseRssItems(res.text(), feedUrl, str(config, "kind", "NEWS_ARTICLE") as DocumentKind), httpStatus: res.status };
  },
};

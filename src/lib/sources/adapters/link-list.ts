// A listing page whose links point at documents (e.g. Cabarrus OpenCities
// public-notice PDFs). Each matching link becomes a document.
import * as cheerio from "cheerio";
import type { DocumentKind } from "@/generated/prisma/client";
import { canonicalUrl } from "../canonical";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

type KindRule = { pattern: string; kind: DocumentKind };

export function parseLinkList(
  html: string,
  pageUrl: string,
  opts: { linkPattern: string; kind: DocumentKind; kindRules?: KindRule[] },
): DiscoveredItem[] {
  const $ = cheerio.load(html);
  const match = new RegExp(opts.linkPattern, "i");
  const seen = new Map<string, DiscoveredItem>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")!;
    let url: string;
    try {
      url = canonicalUrl(href, pageUrl);
    } catch {
      return;
    }
    if (!match.test(url)) return;
    const anchor = $(el).text().replace(/\s+/g, " ").trim();
    const fileName = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? url);
    const title = anchor && !/^(download|view|pdf|here)$/i.test(anchor) ? anchor : fileName;
    const rule = opts.kindRules?.find((r) => new RegExp(r.pattern, "i").test(`${title} ${url}`));
    const existing = seen.get(url);
    if (!existing || existing.title.length < title.length) seen.set(url, { url, title, kind: rule?.kind ?? opts.kind });
  });
  return [...seen.values()];
}

export const linkListAdapter: SourceAdapter = {
  key: "link-list",
  description: "Listing page; links matching a pattern are documents fetched individually.",
  async discover({ fetcher, sourceUrl, config }) {
    const res = await fetcher.get(sourceUrl, "text/html");
    const items = parseLinkList(res.text(), res.url, {
      linkPattern: str(config, "linkPattern"),
      kind: str(config, "kind", "OTHER") as DocumentKind,
      kindRules: Array.isArray(config.kindRules) ? (config.kindRules as KindRule[]) : undefined,
    });
    return { items, httpStatus: res.status };
  },
};

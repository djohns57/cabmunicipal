// A listing page whose links point at documents (e.g. Cabarrus OpenCities
// public-notice PDFs, or a small town's Agendas & Minutes page). Each matching
// link becomes a document. Optional settings:
//  - sections: the page is split at its headings (h1-h4); a link takes the body
//    and kind of the first section rule whose heading pattern matches. Links in
//    sections with no matching rule are skipped.
//  - meetingBody / meetingLabel: link the file to the meeting on the date read
//    from its link text or file name (only when the text states a full date).
//  - excludePattern: links whose text or URL match are skipped (e.g. packets).
//  - maxAgeDays: files whose stated date is older are skipped; files with no
//    readable date are skipped too, so an old archive never floods the feed.
//  - dropParams: cache-buster query parameters to remove from file URLs.
import * as cheerio from "cheerio";
import type { DocumentKind, MeetingBody } from "@/generated/prisma/client";
import { canonicalUrl } from "../canonical";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

type KindRule = { pattern: string; kind: DocumentKind };
type SectionRule = { heading: string; kind?: DocumentKind; body?: MeetingBody; label?: string };
export type LinkListOptions = {
  linkPattern: string;
  kind: DocumentKind;
  kindRules?: KindRule[];
  sections?: SectionRule[];
  meetingBody?: MeetingBody;
  meetingLabel?: string;
  excludePattern?: string;
  /** YYYY-MM-DD: skip files dated before this (and undated files). */
  since?: string;
  /** Cache-buster query parameters (DNN "ver", Revize "t"): the file is the same document. */
  dropParams?: string[];
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number | string) => String(n).padStart(2, "0");
const year4 = (y: string) => (y.length === 2 ? `20${y}` : y);

/**
 * The date a file name or link text states. `day` is false when only a month
 * and year are given ("January 2026 Minutes"), so it can filter but not name a meeting.
 */
export function statedDate(text: string): { date: string; day: boolean } | null {
  const t = text.replace(/%20/g, " ").replace(/_/g, " ");
  let m = /\b(20\d{2})[-.](\d{1,2})[-.](\d{1,2})\b/.exec(t); // 2026-01-13, 2024.3.16
  if (m) return ok(m[1], m[2], m[3]);
  m = /\b(\d{1,2})[-.](\d{1,2})[-.](20\d{2}|\d{2})(?!\d)/.exec(t); // 12-8-2026, 10.27.25, 11.10.2026
  if (m) return ok(year4(m[3]), m[1], m[2]);
  m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})/i.exec(t); // December 8, 2026
  if (m) return ok(m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, m[2]);
  m = /\b(20\d{2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(t); // 2024 June 24
  if (m) return ok(m[1], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, m[3]);
  m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(20\d{2})/i.exec(t); // January 2026
  if (m) return { date: `${m[2]}-${pad(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1)}-01`, day: false };
  return null;
}
function ok(y: string, mo: string | number, d: string): { date: string; day: boolean } | null {
  const month = Number(mo), day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { date: `${y}-${pad(month)}-${pad(day)}`, day: true };
}

/** Splits HTML at headings: [{ heading, html }]. Content before the first heading has heading "". */
function sectionsOf(html: string): { heading: string; html: string }[] {
  const parts = html.split(/(?=<h[1-4]\b)/i);
  return parts.map((p) => {
    const h = /^<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i.exec(p);
    return { heading: h ? cheerio.load(h[1]).text().replace(/\s+/g, " ").trim() : "", html: p };
  });
}

export function parseLinkList(html: string, pageUrl: string, opts: LinkListOptions): DiscoveredItem[] {
  const match = new RegExp(opts.linkPattern, "i");
  const exclude = opts.excludePattern ? new RegExp(opts.excludePattern, "i") : null;
  const seen = new Map<string, DiscoveredItem>();
  const chunks = opts.sections ? sectionsOf(html) : [{ heading: "", html }];
  for (const chunk of chunks) {
    const rule = opts.sections?.find((s) => new RegExp(s.heading, "i").test(chunk.heading));
    if (opts.sections && !rule) continue;
    const $ = cheerio.load(chunk.html);
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href")!;
      let url: string;
      try {
        url = canonicalUrl(href, pageUrl);
        if (opts.dropParams?.length) {
          const u = new URL(url);
          for (const p of opts.dropParams) u.searchParams.delete(p);
          url = u.toString();
        }
      } catch {
        return;
      }
      if (!match.test(url)) return;
      const anchor = $(el).text().replace(/\s+/g, " ").trim();
      const fileName = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? url);
      const title = anchor && !/^(download|view|pdf|here)$/i.test(anchor) ? anchor : fileName;
      if (exclude?.test(`${title} ${decodeURIComponent(url)}`)) return;
      const stated = statedDate(title) ?? statedDate(fileName);
      if (opts.since && (!stated || stated.date < opts.since)) return;
      const kindRule = opts.kindRules?.find((r) => new RegExp(r.pattern, "i").test(`${title} ${url}`));
      const kind = kindRule?.kind ?? rule?.kind ?? opts.kind;
      const body = rule?.body ?? opts.meetingBody;
      const label = rule?.label ?? opts.meetingLabel;
      const item: DiscoveredItem = { url, title: label && stated?.day ? `${label} (${stated.date}): ${title}` : title, kind };
      if (body && label && stated?.day) item.meeting = { body, date: stated.date, title: label };
      const existing = seen.get(url);
      if (!existing || existing.title.length < item.title.length) seen.set(url, item);
    });
  }
  return [...seen.values()];
}

export const linkListAdapter: SourceAdapter = {
  key: "link-list",
  description: "Listing page; links matching a pattern are documents fetched individually.",
  async discover({ fetcher, sourceUrl, config }) {
    const res = await fetcher.get(sourceUrl, "text/html");
    const maxAgeDays = typeof config.maxAgeDays === "number" ? config.maxAgeDays : null;
    const items = parseLinkList(res.text(), res.url, {
      linkPattern: str(config, "linkPattern"),
      kind: str(config, "kind", "OTHER") as DocumentKind,
      kindRules: Array.isArray(config.kindRules) ? (config.kindRules as KindRule[]) : undefined,
      sections: Array.isArray(config.sections) ? (config.sections as SectionRule[]) : undefined,
      meetingBody: typeof config.meetingBody === "string" ? (config.meetingBody as MeetingBody) : undefined,
      meetingLabel: typeof config.meetingLabel === "string" ? config.meetingLabel : undefined,
      excludePattern: typeof config.excludePattern === "string" ? config.excludePattern : undefined,
      dropParams: Array.isArray(config.dropParams) ? (config.dropParams as string[]) : undefined,
      since: maxAgeDays ? new Date(Date.now() - maxAgeDays * 86_400_000).toISOString().slice(0, 10) : undefined,
    });
    items.sort((a, b) => (b.meeting?.date ?? "").localeCompare(a.meeting?.date ?? ""));
    return { items, httpStatus: res.status, note: `${items.length} files${maxAgeDays ? ` dated in the last ${maxAgeDays} days` : ""}` };
  },
};

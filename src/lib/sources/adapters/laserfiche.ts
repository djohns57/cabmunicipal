// Cabarrus County's public Laserfiche WebLink archive (docs.cabarruscounty.us).
// WebLink publishes an official RSS feed for every folder
// (/WebLink/rss/dbid/<db>/folder/<id>/feed.rss). Each item is a sub-folder or a
// document, and a document's description carries the archive's own metadata
// ("Doc Type: Minutes ... Date: 11/2/2026, Board: Board of Commissioners,
// Meeting Type: Work Session"). Year sub-folders are followed (newest first), so
// the source keeps working when the clerk opens next year's folder.
// The file itself is ElectronicFile.aspx (a PDF or Word document).
import { XMLParser } from "fast-xml-parser";
import type { DocumentKind, MeetingBody } from "@/generated/prisma/client";
import { meetingDate } from "@/lib/meetings/dates";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

const parser = new XMLParser({ ignoreAttributes: true, trimValues: true, processEntities: true, htmlEntities: true });

export type LaserficheEntry = {
  id: string;
  title: string;
  isFolder: boolean;
  pubDate?: Date;
  meta: Record<string, string>;
};

function list<T>(v: T | T[] | undefined): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

function text(v: unknown): string {
  return v == null || typeof v === "object" ? "" : String(v);
}

/** Entries of one WebLink folder feed. */
export function parseLaserficheFeed(xml: string): LaserficheEntry[] {
  const doc = parser.parse(xml);
  const items = list(doc?.rss?.channel?.item as Record<string, unknown>[] | undefined);
  return items.flatMap((item) => {
    const link = text(item.link);
    const title = text(item.title).replace(/\s+/g, " ").trim();
    const folder = /startid=(\d+)/i.exec(link);
    const docId = /[?&]id=(\d+)/i.exec(link);
    if (!title || (!folder && !docId)) return [];
    const description = text(item.description).replace(/<[^>]+>/g, " ");
    const meta: Record<string, string> = {};
    const line = /Doc Type:([^\n]*)/i.exec(description)?.[0] ?? "";
    for (const part of line.split(/,|\s-\s/)) {
      const m = /^\s*([A-Za-z ]+):\s*(.+?)\s*$/.exec(part);
      if (m) meta[m[1].trim().toLowerCase()] = m[2].trim();
    }
    const pub = text(item.pubDate) ? new Date(text(item.pubDate)) : undefined;
    return [{
      id: (folder ?? docId)![1],
      title,
      isFolder: Boolean(folder),
      pubDate: pub && !Number.isNaN(pub.getTime()) ? pub : undefined,
      meta,
    }];
  });
}

/** The meeting date of an archive document: its metadata Date, else a date in its title. */
export function laserficheMeetingDate(entry: LaserficheEntry): string | null {
  const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(entry.meta.date ?? "");
  if (d) return `${d[3]}-${d[1].padStart(2, "0")}-${d[2].padStart(2, "0")}`;
  const t = entry.title.replace(/[-_]+/g, " ");
  const ymd = /\b(20\d{2}) (\d{2}) (\d{2})\b/.exec(t);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  return meetingDate(t);
}

export type LaserficheOptions = {
  base: string; // https://docs.cabarruscounty.us/WebLink
  dbid: string;
  kind: DocumentKind;
  meetingBody?: MeetingBody;
  meetingLabel?: string;
};

export function fileUrl(o: Pick<LaserficheOptions, "base" | "dbid">, id: string) {
  return `${o.base.replace(/\/$/, "")}/ElectronicFile.aspx?docid=${id}&dbid=${o.dbid}`;
}

export function toItems(entries: LaserficheEntry[], o: LaserficheOptions): DiscoveredItem[] {
  return entries.filter((e) => !e.isFolder).map((e) => {
    const item: DiscoveredItem = { url: fileUrl(o, e.id), title: e.title, kind: o.kind, publishedAt: e.pubDate };
    const day = o.meetingBody ? laserficheMeetingDate(e) : null;
    if (o.meetingBody && day) {
      const type = e.meta["meeting type"];
      item.meeting = { body: o.meetingBody, date: day, title: [o.meetingLabel, type].filter(Boolean).join(" ") || e.title };
    }
    return item;
  });
}

/** Year folders (titles like "2026"), newest first. */
export function yearFolders(entries: LaserficheEntry[]): LaserficheEntry[] {
  return entries.filter((e) => e.isFolder && /^\d{4}$/.test(e.title)).sort((a, b) => Number(b.title) - Number(a.title));
}

export const laserficheAdapter: SourceAdapter = {
  key: "laserfiche-folder",
  description: "A folder of the county's Laserfiche WebLink archive via its official RSS feeds; follows the newest year folders.",
  async discover({ fetcher, config }) {
    const o: LaserficheOptions = {
      base: str(config, "base", "https://docs.cabarruscounty.us/WebLink"),
      dbid: str(config, "dbid", "1"),
      kind: str(config, "kind", "OTHER") as DocumentKind,
      meetingBody: typeof config.meetingBody === "string" ? (config.meetingBody as MeetingBody) : undefined,
      meetingLabel: typeof config.meetingLabel === "string" ? config.meetingLabel : undefined,
    };
    const folderId = str(config, "folderId");
    const years = typeof config.years === "number" ? config.years : 2;
    const feed = (id: string) => `${o.base.replace(/\/$/, "")}/rss/dbid/${o.dbid}/folder/${id}/feed.rss`;
    const top = await fetcher.get(feed(folderId), "application/rss+xml, application/xml;q=0.9");
    const entries = parseLaserficheFeed(top.text());
    const docs = [...entries];
    for (const y of yearFolders(entries).slice(0, years)) {
      const res = await fetcher.get(feed(y.id), "application/rss+xml, application/xml;q=0.9");
      docs.push(...parseLaserficheFeed(res.text()));
    }
    // Only the last maxAgeDays (by meeting date, else archive date), newest first,
    // so a backlog is fetched from the most recent meeting back.
    const cutoff = Date.now() - (typeof config.maxAgeDays === "number" ? config.maxAgeDays : 400) * 86_400_000;
    const items = toItems(docs, o)
      .filter((i) => {
        const when = i.meeting ? Date.parse(`${i.meeting.date}T12:00:00Z`) : i.publishedAt?.getTime();
        return when == null || when >= cutoff;
      }).sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));
    return { items, httpStatus: top.status };
  },
};

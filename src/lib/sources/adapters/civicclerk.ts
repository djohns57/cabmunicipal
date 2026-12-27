// Harrisburg's Agendas & Minutes page embeds a CivicClerk portal. CivicClerk
// serves the same data from a public, read-only OData API
// (https://<tenant>.api.civicclerk.com/v1). Its robots.txt allows all agents
// except named AI-training crawlers, and its content signals say
// "search=yes, ai-train=no, use=reference": we only read and cite, never train.
// Each event lists its published files (Agenda, Agenda Packet, Minutes...).
// A file is downloaded from Meetings/GetMeetingFileStream(fileId=N,plainText=false),
// which returns the official PDF.
import type { DocumentKind, MeetingBody } from "@/generated/prisma/client";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

export type CivicClerkFile = { fileId: number; type: string; name: string; publishOn?: string | null };
export type CivicClerkEvent = {
  id: number;
  eventName: string;
  startDateTime: string;
  categoryName?: string | null;
  publishedFiles?: CivicClerkFile[] | null;
};

/** CivicClerk category names to meeting bodies. Unlisted categories are OTHER. */
export const CATEGORY_BODY: Record<string, MeetingBody> = {
  "town council": "TOWN_COUNCIL",
  "planning and zoning": "PLANNING_BOARD",
  "board of adjustment": "BOARD_OF_ADJUSTMENT",
};

export function bodyFor(category: string | null | undefined, map: Record<string, MeetingBody> = CATEGORY_BODY): MeetingBody {
  return map[(category ?? "").trim().toLowerCase()] ?? "OTHER";
}

/**
 * Agenda and Minutes files. Agenda Packets (large, mostly staff reports) are
 * skipped unless the source sets includePackets, for portals like Kannapolis's
 * that publish only the packet.
 */
export function kindFor(fileType: string, includePackets = false): DocumentKind | null {
  const t = fileType.toLowerCase();
  if (t.includes("minute")) return "MINUTES";
  if (t === "agenda") return "AGENDA";
  if (includePackets && t === "agenda packet") return "AGENDA";
  return null;
}

export function fileUrl(apiBase: string, fileId: number): string {
  return `${apiBase.replace(/\/$/, "")}/Meetings/GetMeetingFileStream(fileId=${fileId},plainText=false)`;
}

/**
 * The event's calendar date. CivicClerk stores the meeting's local (Eastern)
 * wall-clock time, so the date part is the meeting date as the town states it.
 */
export function eventDate(e: Pick<CivicClerkEvent, "startDateTime">): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(e.startDateTime ?? "");
  return m ? m[1] : null;
}

export type ToItemsOptions = { categories?: Record<string, MeetingBody>; includePackets?: boolean; labelPrefix?: string };

export function toItems(events: CivicClerkEvent[], apiBase: string, opts: ToItemsOptions = {}): DiscoveredItem[] {
  const items: DiscoveredItem[] = [];
  for (const e of events) {
    const date = eventDate(e);
    if (!date) continue;
    const name = e.eventName.trim() || e.categoryName || "Meeting";
    const label = opts.labelPrefix && !name.toLowerCase().startsWith(opts.labelPrefix.toLowerCase()) ? `${opts.labelPrefix} ${name}` : name;
    const map = opts.categories ? Object.fromEntries(Object.entries(opts.categories).map(([k, v]) => [k.toLowerCase(), v])) : undefined;
    for (const f of e.publishedFiles ?? []) {
      const kind = kindFor(f.type, opts.includePackets);
      if (!kind) continue;
      const published = f.publishOn ? new Date(f.publishOn) : undefined;
      items.push({
        url: fileUrl(apiBase, f.fileId),
        title: `${label} (${date}): ${f.name || f.type}`,
        kind,
        publishedAt: published && !Number.isNaN(published.getTime()) ? published : undefined,
        meeting: { body: bodyFor(e.categoryName, map), date, title: label },
      });
    }
  }
  return items;
}

export const civicClerkAdapter: SourceAdapter = {
  key: "civicclerk",
  description: "A CivicClerk agenda portal via its public read-only API: published agendas and minutes, linked to their meetings.",
  async discover({ fetcher, config }) {
    const apiBase = str(config, "apiBase");
    const pastDays = typeof config.maxAgeDays === "number" ? config.maxAgeDays : 120;
    const aheadDays = typeof config.aheadDays === "number" ? config.aheadDays : 45;
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const filter = `startDateTime ge ${day(-pastDays)} and startDateTime le ${day(aheadDays)}`;
    const url = `${apiBase.replace(/\/$/, "")}/Events?$top=200&$orderby=startDateTime desc&$filter=${encodeURIComponent(filter)}`;
    const res = await fetcher.get(url.replace(/ /g, "%20"), "application/json");
    const body = JSON.parse(res.text()) as { value?: CivicClerkEvent[] };
    if (!Array.isArray(body.value)) throw new Error("CivicClerk Events response has no value array");
    const items = toItems(body.value, apiBase, {
      categories: config.categories && typeof config.categories === "object" ? (config.categories as Record<string, MeetingBody>) : undefined,
      includePackets: config.includePackets === true,
      labelPrefix: typeof config.labelPrefix === "string" ? config.labelPrefix : undefined,
    })
      .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));
    const withFiles = body.value.filter((e) => (e.publishedFiles ?? []).length).length;
    return { items, httpStatus: res.status, note: `${body.value.length} events, ${withFiles} with published files` };
  },
};

// Cablecast public API (the county's own government-channel video library).
// GET {apiBase}/shows?include=vod lists recent shows; each show in the configured
// categories becomes a VIDEO document and, when its date can be read, a meeting.
// The body is the show's published metadata only; no video is downloaded here.
import type { MeetingBody } from "@/generated/prisma/client";
import { meetingDate } from "@/lib/meetings/dates";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

type CablecastShow = {
  id: number;
  title?: string;
  cgTitle?: string;
  eventDate?: string;
  category?: number;
  vods?: number[];
  hasCaptions?: boolean;
  comments?: string;
};
type CablecastVod = { id: number; url?: string; isWatchable?: boolean; webVtt?: unknown; length?: number };
export type CablecastListing = { shows?: CablecastShow[]; vods?: CablecastVod[] };

/** `exclude`: titles of other bodies' meetings aired on this channel (e.g. a neighboring county). */
export type CategoryRule = { id: number; body: MeetingBody; label: string; exclude?: string };

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function parseCablecastShows(listing: CablecastListing, apiBase: string, rules: CategoryRule[], now = new Date()): DiscoveredItem[] {
  const vods = new Map((listing.vods ?? []).map((v) => [v.id, v]));
  return (listing.shows ?? []).flatMap((show) => {
    const rule = rules.find((r) => r.id === show.category);
    if (!rule) return [];
    const raw = (show.cgTitle || show.title || "").trim();
    if (!raw) return [];
    const internal = (show.title ?? "").trim();
    const aired = show.eventDate ? new Date(show.eventDate) : undefined;
    const airedOk = aired && !Number.isNaN(aired.getTime()) ? aired : undefined;
    const vod = (show.vods ?? []).map((id) => vods.get(id)).find((v) => v?.url && v.isWatchable !== false);
    const url = `${apiBase.replace(/\/$/, "")}/shows/${show.id}`;
    // The display title may omit the date; the internal file title usually has it.
    const day = meetingDate(`${raw} ${internal}`, airedOk, true);
    const excluded = rule.exclude ? new RegExp(rule.exclude, "i").test(`${raw} ${internal}`) : false;
    const lines = [
      `Show: ${raw}`,
      internal && internal !== raw ? `Listing title: ${internal}` : null,
      `Category: ${rule.label}`,
      airedOk ? `Aired: ${airedOk.toISOString()}` : null,
      `Video on demand: ${vod?.url ?? "not published"}`,
      `Captions on broadcast: ${show.hasCaptions ? "yes" : "no"}`,
      show.comments ? `Notes: ${show.comments}` : null,
    ].filter(Boolean);
    const item: DiscoveredItem = {
      url,
      title: `${rule.label}: ${raw}`,
      kind: "VIDEO",
      publishedAt: airedOk,
      inline: { mimeType: "text/html", body: `<h1>${escapeHtml(rule.label)}: ${escapeHtml(raw)}</h1>\n<pre>${escapeHtml(lines.join("\n"))}</pre>` },
    };
    // Only past or same-day shows are recorded meetings.
    if (excluded) item.notAMeeting = true;
    else if (day && Date.parse(day) <= now.getTime()) {
      const title = raw.replace(/\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*$/, "") || `${rule.label} meeting`;
      item.meeting = { body: rule.body, date: day, title, videoUrl: vod?.url };
    } else item.notAMeeting = true;
    return [item];
  });
}

export const cablecastAdapter: SourceAdapter = {
  key: "cablecast",
  description: "Cablecast public API: recent shows in chosen categories, with video-on-demand links.",
  async discover({ fetcher, config }) {
    const apiBase = str(config, "apiBase");
    const rules = (config.categories as CategoryRule[] | undefined) ?? [];
    if (!rules.length) throw new Error("adapterConfig.categories is required");
    const pageSize = typeof config.pageSize === "number" ? config.pageSize : 60;
    const res = await fetcher.get(`${apiBase.replace(/\/$/, "")}/shows?page_size=${pageSize}&include=vod`, "application/json");
    let listing: CablecastListing;
    try {
      listing = JSON.parse(res.text()) as CablecastListing;
    } catch {
      throw new Error("Cablecast API did not return JSON");
    }
    if (!Array.isArray(listing.shows)) throw new Error("Cablecast API response has no shows array");
    return { items: parseCablecastShows(listing, apiBase, rules), httpStatus: res.status };
  },
};

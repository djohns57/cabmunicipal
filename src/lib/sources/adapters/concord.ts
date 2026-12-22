// City of Concord (concordnc.gov, a DNN site behind Cloudflare). Verified
// 2026-12-22 from a Vercel Sandbox: robots.txt allows all agents ("Allow: /")
// with content signals "search=yes, ai-train=no, use=reference" (we read and
// cite, never train). Two official listings:
//  1. Council Agenda page: one table, newest first, columns Meeting Type |
//     Meeting Date (MM-DD-YYYY) | Meeting Agenda | Agenda Packet | Sewer
//     Allocation Packet | Meeting Minutes. Agendas and minutes (including
//     "ACTION" agendas, which record the actions taken) are plain PDFs.
//  2. Planning & Zoning Commission meetings (apps.concordnc.gov): a list of
//     meeting pages, each with its agenda file and the cases heard.
import type { DocumentKind } from "@/generated/prisma/client";
import type { DiscoveredItem, SourceAdapter } from "./types";

const cellText = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

function links(html: string, base: string): { href: string; text: string }[] {
  const out: { href: string; text: string }[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const u = new URL(m[1].replace(/&amp;/g, "&"), base);
      u.searchParams.delete("ver"); // a cache-buster: the file is the same document
      out.push({ href: u.toString(), text: cellText(m[2]) });
    } catch {
      /* skip malformed links */
    }
  }
  return out;
}

/** "12-10-2026" or "1-8-2026" to "2026-12-10". */
export function usDate(s: string): string | null {
  const m = /(\d{1,2})-(\d{1,2})-(\d{4})/.exec(s);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}

/** Rows of the Council Agenda table to agenda and minutes items. */
export function councilTableItems(html: string, base: string, sinceDate: string): DiscoveredItem[] {
  const items: DiscoveredItem[] = [];
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    if (cells.length < 6) continue;
    const type = cellText(cells[0]) || "Meeting";
    const date = usDate(cellText(cells[1]));
    if (!date || date < sinceDate) continue;
    const label = `Concord City Council ${type}`;
    const add = (cell: string, kind: DocumentKind) => {
      for (const l of links(cell, base)) {
        if (!/\.pdf$/i.test(new URL(l.href).pathname)) continue;
        items.push({ url: l.href, title: `${label} (${date}): ${l.text || "file"}`, kind, meeting: { body: "CITY_COUNCIL", date, title: label } });
      }
    };
    add(cells[2], "AGENDA"); // Meeting Agenda (packets and sewer allocation packets are skipped: large staff material)
    add(cells[5], "MINUTES"); // Meeting Minutes (adopted minutes or the action agenda)
  }
  return items;
}

/** Planning & Zoning list page to meeting pages (date, url). */
export function pzMeetings(html: string, base: string): { date: string; url: string; subject: string }[] {
  const out: { date: string; url: string; subject: string }[] = [];
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const link = links(row[1], base).find((l) => /\/MeetingDetails\.html$/i.test(new URL(l.href).pathname));
    const m = link && /\/(\d{4}-\d{2}-\d{2})\/MeetingDetails\.html$/i.exec(new URL(link.href).pathname);
    if (!link || !m) continue;
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => cellText(c[1]));
    out.push({ date: m[1], url: link.href, subject: cells[cells.length - 1] || "Meeting" });
  }
  return out;
}

/** Agenda and minutes files on a P&Z meeting page (staff reports are skipped). */
export function pzFiles(html: string, pageUrl: string, date: string): DiscoveredItem[] {
  const label = "Concord Planning & Zoning Commission";
  return links(html, pageUrl)
    .filter((l) => /\.pdf$/i.test(new URL(l.href).pathname) && !/\/Cases\//i.test(l.href))
    .flatMap((l): DiscoveredItem[] => {
      const kind: DocumentKind | null = /minute/i.test(l.text) ? "MINUTES" : /agenda/i.test(l.text) ? "AGENDA" : null;
      return kind ? [{ url: l.href, title: `${label} (${date}): ${l.text}`, kind, meeting: { body: "PLANNING_BOARD", date, title: label } }] : [];
    });
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

export const concordCouncilAdapter: SourceAdapter = {
  key: "concord-council",
  description: "Concord's Council Agenda page: agendas and minutes (PDF) for regular meetings and work sessions, linked to their meetings.",
  async discover({ fetcher, sourceUrl, config }) {
    const res = await fetcher.get(sourceUrl, "text/html");
    const html = res.text();
    if (!/Meeting Minutes/i.test(html)) throw new Error("Council Agenda table not found on the page (layout changed?)");
    const items = councilTableItems(html, sourceUrl, daysAgo(typeof config.maxAgeDays === "number" ? config.maxAgeDays : 120));
    return { items, httpStatus: res.status, note: `${items.length} agenda and minutes files in the last ${config.maxAgeDays ?? 120} days` };
  },
};

export const concordPlanningAdapter: SourceAdapter = {
  key: "concord-pz",
  description: "Concord Planning & Zoning Commission meeting pages: each meeting's agenda (and minutes, if posted), linked to the meeting.",
  async discover({ fetcher, sourceUrl, config }) {
    const res = await fetcher.get(sourceUrl, "text/html");
    const since = daysAgo(typeof config.maxAgeDays === "number" ? config.maxAgeDays : 90);
    const meetings = pzMeetings(res.text(), sourceUrl).filter((m) => m.date >= since).slice(0, typeof config.maxMeetings === "number" ? config.maxMeetings : 4);
    if (!meetings.length && !/MeetingDetails/i.test(res.text())) throw new Error("No Planning & Zoning meeting links found (layout changed?)");
    const items: DiscoveredItem[] = [];
    for (const m of meetings) {
      const page = await fetcher.get(m.url, "text/html");
      items.push(...pzFiles(page.text(), m.url, m.date));
    }
    return { items, httpStatus: res.status, note: `${meetings.length} recent meetings, ${items.length} agenda/minutes files` };
  },
};

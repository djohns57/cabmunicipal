// Pure briefing composition and validation (no database), so both are testable.
export type BriefingSourceHealth = { name: string; status: string; lastSuccessAt: Date | null; note: string | null };
export type BriefingEntry = {
  id: string;
  headline: string;
  priority: "CRITICAL" | "HIGH" | "ROUTINE" | "LOW";
  category: string;
  evidenceType: string;
  whatHappened: string;
  quote: string | null;
  whyItMatters: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  /** e.g. "Meeting Dec 21, 2026 · Published Dec 8, 2026" (see itemDates). */
  dates?: string;
  /** Items from other Cabarrus cities (e.g. "City of Concord") get a section per city after Harrisburg and county items. */
  jurisdiction?: string;
  isTest: boolean;
};
export type UpcomingEntry = { when: string; headline: string };
/** A meeting record newly found in an official video source (date and body only, no content claims). */
export type MeetingEntry = { date: string; body: string; title: string; url: string | null };
/** A motion heard in a meeting recording (machine-read from the transcript, not official). */
export type VoteEntry = { date: string; body: string; at: string; result: string; motion: string; url: string };
export type BriefingInput = {
  date: string; // YYYY-MM-DD Eastern
  appUrl: string;
  items: BriefingEntry[];
  upcoming: UpcomingEntry[];
  sources: BriefingSourceHealth[];
  /** System notices shown first, e.g. an expiring email permission. */
  notices?: string[];
  meetings?: MeetingEntry[];
  votes?: VoteEntry[];
};

const local = (e: BriefingEntry) => !e.jurisdiction;
type Section = { key: string; title: string; match: (e: BriefingEntry) => boolean };
const LOCAL_SECTIONS: Section[] = [
  { key: "priority", title: "Priority developments", match: (e: BriefingEntry) => local(e) && (e.priority === "CRITICAL" || e.priority === "HIGH") },
  { key: "routine", title: "Other developments", match: (e: BriefingEntry) => local(e) && e.priority === "ROUTINE" },
  { key: "minor", title: "Minor items", match: (e: BriefingEntry) => local(e) && e.priority === "LOW" },
];
/** Section key for another city: "concord" kept for City of Concord (earlier briefings use it). */
const cityKey = (j: string) => (j === "City of Concord" ? "concord" : `city:${j.toLowerCase().replace(/[^a-z]+/g, "-")}`);
/** Harrisburg and county sections, then one section per other city in the order the items arrive. */
function sectionsFor(items: BriefingEntry[]): Section[] {
  const cities = [...new Set(items.map((e) => e.jurisdiction).filter((j): j is string => !!j))];
  return [...LOCAL_SECTIONS, ...cities.map((j) => ({ key: cityKey(j), title: j, match: (e: BriefingEntry) => e.jurisdiction === j }))];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EVIDENCE: Record<string, string> = {
  CONFIRMED_FACT: "Confirmed", OFFICIAL_PROPOSAL: "Proposal", PUBLIC_COMMENT: "Public comment", UNVERIFIED: "Unverified",
};

export function sectionFor(e: BriefingEntry): string {
  return e.jurisdiction ? cityKey(e.jurisdiction) : LOCAL_SECTIONS.find((s) => s.match(e))!.key;
}

export function validateBriefing(input: BriefingInput): string[] {
  const errors: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) errors.push("Bad briefing date");
  for (const e of input.items) {
    if (e.isTest) errors.push(`Test record included: ${e.headline}`);
    if (!e.sourceUrl) errors.push(`No source link: ${e.headline}`);
    if (!e.headline.trim() || !e.whatHappened.trim()) errors.push(`Empty item ${e.id}`);
  }
  if (new Set(input.items.map((e) => e.id)).size !== input.items.length) errors.push("Duplicate items");
  if (input.sources.length === 0) errors.push("Source health missing");
  if (input.items.length > 60) errors.push("Too many items (over 60)");
  for (const v of input.votes ?? []) {
    if (!v.motion.trim() || !v.url) errors.push(`Vote without quote or link: ${v.date} ${v.body}`);
  }
  for (const m of input.meetings ?? []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date)) errors.push(`Bad meeting date: ${m.title}`);
  }
  return errors;
}

export function composeBriefing(input: BriefingInput): { subject: string; html: string; text: string } {
  const pretty = new Date(`${input.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const top = input.items.filter((e) => local(e) && (e.priority === "CRITICAL" || e.priority === "HIGH")).length;
  const subject = `Harrisburg & Cabarrus briefing, ${pretty}${top ? ` (${top} priority)` : input.items.length ? "" : " (no new developments)"}`;
  const monitored = input.sources.filter((s) => s.status === "MONITORED").length;

  const html: string[] = [
    `<div style="font-family:Georgia,serif;max-width:680px;margin:auto;color:#111">`,
    `<h1 style="font-size:22px">Municipal briefing</h1><p style="color:#555">${esc(pretty)} · Harrisburg and Cabarrus County, NC</p>`,
  ];
  const text: string[] = [`MUNICIPAL BRIEFING — ${pretty}`, ""];
  for (const n of input.notices ?? []) {
    html.push(`<p style="background:#fff4e5;border:1px solid #f0b86e;padding:8px">${esc(n)}</p>`);
    text.push(`NOTICE: ${n}`, "");
  }

  if (input.items.length === 0) {
    html.push(`<p>No new developments were found in the sources that could be checked since the last briefing.</p>`);
    text.push("No new developments were found in the sources that could be checked since the last briefing.", "");
  }
  for (const s of sectionsFor(input.items)) {
    const list = input.items.filter(s.match);
    if (!list.length) continue;
    html.push(`<h2 style="font-size:17px;border-bottom:1px solid #ddd">${s.title}</h2>`);
    text.push(s.title.toUpperCase());
    for (const e of list) {
      html.push(
        `<div style="margin:14px 0"><p style="margin:0;font-size:12px;color:#666">${e.priority} · ${esc(e.category.replaceAll("_", " ").toLowerCase())} · ${EVIDENCE[e.evidenceType] ?? e.evidenceType}${e.dates ? ` · <b>${esc(e.dates)}</b>` : ""}</p>`,
        `<p style="margin:2px 0;font-weight:bold">${esc(e.headline)}</p><p style="margin:2px 0">${esc(e.whatHappened)}</p>`,
        e.quote ? `<p style="margin:4px 0;font-style:italic;color:#444;border-left:3px solid #2f7d4a;padding-left:8px">“${esc(e.quote)}”</p>` : "",
        `<p style="margin:4px 0;background:#f2eefb;padding:6px 8px"><b>AI analysis:</b> ${esc(e.whyItMatters)}</p>`,
        e.sourceUrl ? `<p style="margin:2px 0;font-size:12px">Source: <a href="${esc(e.sourceUrl)}">${esc(e.sourceTitle ?? e.sourceUrl)}</a></p>` : "",
        `</div>`,
      );
      text.push(`- [${e.priority}] ${e.headline}${e.dates ? ` (${e.dates})` : ""}`, `  ${e.whatHappened}`, ...(e.quote ? [`  "${e.quote}"`] : []), `  AI analysis: ${e.whyItMatters}`, `  Source: ${e.sourceUrl}`, "");
    }
  }
  if (input.meetings?.length) {
    html.push(
      `<h2 style="font-size:17px;border-bottom:1px solid #ddd">Meeting recordings posted</h2><ul>`,
      ...input.meetings.map((m) => `<li>${esc(m.date)} · ${esc(m.body)}: ${m.url ? `<a href="${esc(m.url)}">${esc(m.title)}</a>` : esc(m.title)}</li>`),
      `</ul>`,
    );
    text.push("MEETING RECORDINGS POSTED", ...input.meetings.map((m) => `- ${m.date} ${m.body}: ${m.title}${m.url ? ` (${m.url})` : ""}`), "");
  }
  if (input.votes?.length) {
    const label = (r: string) => (r === "CARRIED" ? "carried" : r === "FAILED" ? "failed" : "result not heard");
    html.push(
      `<h2 style="font-size:17px;border-bottom:1px solid #ddd">Votes heard in meeting recordings</h2><p style="font-size:12px;color:#666">Machine-read from the transcript; quotes checked against it. Not official until the minutes are adopted.</p><ul>`,
      ...input.votes.map((v) => `<li>${esc(v.date)} · ${esc(v.body)} · <a href="${esc(v.url)}">${esc(v.at)}</a> · ${label(v.result)}: “${esc(v.motion)}”</li>`),
      `</ul>`,
    );
    text.push("VOTES HEARD IN MEETING RECORDINGS (machine-read, not official)", ...input.votes.map((v) => `- ${v.date} ${v.body} ${v.at} ${label(v.result)}: "${v.motion}" (${v.url})`), "");
  }
  if (input.upcoming.length) {
    html.push(`<h2 style="font-size:17px;border-bottom:1px solid #ddd">Coming up</h2><ul>`, ...input.upcoming.map((u) => `<li>${esc(u.when)}: ${esc(u.headline)}</li>`), `</ul>`);
    text.push("COMING UP", ...input.upcoming.map((u) => `- ${u.when}: ${u.headline}`), "");
  }
  html.push(`<h2 style="font-size:17px;border-bottom:1px solid #ddd">Source coverage</h2><p>${monitored} of ${input.sources.length} sources checked successfully.</p><ul style="font-size:13px">`);
  text.push("SOURCE COVERAGE", `${monitored} of ${input.sources.length} sources checked successfully.`);
  for (const s of input.sources.filter((x) => x.status !== "MONITORED")) {
    html.push(`<li>${esc(s.name)}: ${esc(s.status.toLowerCase())}${s.note ? ` — ${esc(s.note)}` : ""}</li>`);
    text.push(`- ${s.name}: ${s.status.toLowerCase()}${s.note ? ` — ${s.note}` : ""}`);
  }
  html.push(`</ul><p style="font-size:12px;color:#666">Facts and quotes come from official documents; text marked AI analysis is interpretation. <a href="${esc(input.appUrl)}">Open the dashboard</a>.</p></div>`);
  text.push("", `Facts and quotes come from official documents; "AI analysis" is interpretation. Dashboard: ${input.appUrl}`);
  return { subject, html: html.join(""), text: text.join("\n") };
}

// Official email subscriptions received in the dedicated notices inbox
// (owner's choice 2026-12-17, because the town and county websites block
// automated access). Uses the Gmail API with read-only permission on that
// inbox only. Each verified message becomes a document; its body is the text.
import type { DocumentKind, MeetingBody } from "@/generated/prisma/client";
import { meetingDate } from "@/lib/meetings/dates";
import { CAPTION_EXT, mergeCues, parseCaptions } from "@/lib/transcripts/captions";
import { shareLinks } from "@/lib/transcripts/share-links";
import { SourceAccessError } from "../fetcher";
import { isSubscriptionHousekeeping, messageBody, verifySender, type SenderRule } from "../email-verify";
import type { DiscoveredItem, MeetingRef, SourceAdapter } from "./types";
import { str } from "./types";

const API = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

type Header = { name: string; value: string };
type Part = { filename?: string; mimeType?: string; body?: { data?: string; attachmentId?: string; size?: number }; parts?: Part[] };
type Message = { id: string; internalDate?: string; payload?: Part & { headers?: Header[] } };

/** Caption-file attachments (.srt, .vtt, .sbv) anywhere in the message. */
export function captionAttachments(p: Part | undefined): Part[] {
  if (!p) return [];
  const own = p.filename && CAPTION_EXT.test(p.filename) && (p.body?.attachmentId || p.body?.data) ? [p] : [];
  return [...own, ...(p.parts ?? []).flatMap(captionAttachments)];
}

const MAX_CAPTION_BYTES = 5 * 1024 * 1024;

async function api<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(25_000), cache: "no-store" });
  if (!res.ok) throw new SourceAccessError("FAILED", `Gmail API HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
  return (await res.json()) as T;
}

function kindFor(subject: string, fallback: DocumentKind): DocumentKind {
  if (/minutes/i.test(subject)) return "MINUTES";
  if (/agenda/i.test(subject)) return "AGENDA";
  if (/alert|emergency|warning|boil water|closure/i.test(subject)) return "EMERGENCY_ALERT";
  return fallback;
}

function linksNote(html: string): string {
  const links = shareLinks(html.replace(/&amp;/g, "&"));
  return links.length ? `\n<p>Shared file links in this message: ${links.map((l) => l.replace(/</g, "&lt;")).join(" ")}</p>` : "";
}

export type MeetingRule = { pattern: string; body: MeetingBody; label: string };

/**
 * Links a notice to a meeting when its text names one with a date, e.g. the
 * county's Board Meetings update emails ("December 21, 2026 Meeting of the
 * Board of County Commissioners"). The date is read only from the text right
 * around the matched phrase, so a newsletter that mentions a meeting in
 * passing elsewhere is not linked by accident.
 */
export function meetingFromNotice(subject: string, html: string, rules: MeetingRule[], received?: Date): MeetingRef | undefined {
  const text = `${subject}\n${html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ")}`;
  for (const r of rules) {
    const m = new RegExp(r.pattern, "i").exec(text);
    if (!m) continue;
    const window = text.slice(Math.max(0, m.index - 80), m.index + m[0].length + 80);
    const date = meetingDate(window, received);
    if (!date) continue;
    const type = /work session/i.test(window) ? "Work Session" : /special/i.test(window) ? "Special Meeting" : /regular/i.test(window) ? "Regular Meeting" : "";
    return { body: r.body, date, title: [r.label, type].filter(Boolean).join(" ") };
  }
  return undefined;
}

export const gmailNoticesAdapter: SourceAdapter = {
  key: "gmail-notices",
  description: "Official email subscriptions in the dedicated notices inbox (Gmail API, read-only, verified senders only).",
  async discover({ config }) {
    const rules = (config.senders as SenderRule[] | undefined) ?? [];
    if (!rules.length) throw new Error("adapterConfig.senders is required");
    let token: string;
    try {
      // Loaded lazily: the OAuth module is server-only.
      const { accessToken, NOTICES_PROVIDER } = await import("@/lib/google/oauth");
      token = await accessToken(NOTICES_PROVIDER);
    } catch (err) {
      throw new SourceAccessError("FAILED", `${(err as Error).message}. Connect the notices inbox in Settings.`);
    }
    const q = `from:(${rules.map((r) => r.domain).join(" OR ")}) newer_than:${typeof config.days === "number" ? config.days : 45}d -in:sent -in:drafts -in:spam`;
    const list = await api<{ messages?: { id: string }[] }>(`${API}?maxResults=40&q=${encodeURIComponent(q)}`, token);
    const items: DiscoveredItem[] = [];
    const skipped: string[] = [];
    for (const { id } of list.messages ?? []) {
      const m = await api<Message>(`${API}/${id}?format=full`, token);
      const headers = m.payload?.headers ?? [];
      const h = (n: string) => headers.filter((x) => x.name.toLowerCase() === n).map((x) => x.value);
      const subject = (h("subject")[0] ?? "(no subject)").trim();
      if (isSubscriptionHousekeeping(subject)) {
        skipped.push(`${subject}: subscription housekeeping, not a notice`);
        continue;
      }
      const hasCaptions = Boolean(config.captionMeeting) && captionAttachments(m.payload).length > 0;
      const body = (m.payload ? messageBody(m.payload as never) : null) ?? (hasCaptions ? { html: "" } : null);
      if (!body) {
        skipped.push(`${subject}: no readable body`);
        continue;
      }
      const verdict = verifySender(h("from")[0] ?? "", h("authentication-results"), rules, `${subject} ${body.html}`);
      if (!verdict.ok) {
        skipped.push(`${subject}: ${verdict.reason}`);
        continue;
      }
      const received = m.internalDate ? new Date(Number(m.internalDate)) : undefined;
      // Official caption files sent by the government (e.g. the town's meeting captions).
      const cm = config.captionMeeting as { body: MeetingBody; label: string } | undefined;
      for (const part of cm ? captionAttachments(m.payload) : []) {
        if ((part.body?.size ?? 0) > MAX_CAPTION_BYTES) { skipped.push(`${part.filename}: caption file too large`); continue; }
        const data = part.body?.data ?? (await api<{ data: string }>(`${API}/${id}/attachments/${part.body!.attachmentId}`, token)).data;
        const cues = parseCaptions(Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
        if (!cues.length) { skipped.push(`${part.filename}: no caption cues found`); continue; }
        const date = meetingDate(`${part.filename!.replace(/[-_.]+/g, " ")} ${subject}`, received);
        const text = cues.map((c) => c.text).join("\n");
        items.push({
          url: `https://mail.google.com/mail/#all/${id}/${encodeURIComponent(part.filename!)}`,
          title: `${subject}: ${part.filename}`,
          kind: "OTHER",
          publishedAt: received,
          inline: { mimeType: "text/html", body: `<h1>${part.filename!.replace(/</g, "&lt;")}</h1>\n<pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` },
          ...(date ? { meeting: { body: cm!.body, date, title: cm!.label } } : {}),
          captions: { segments: mergeCues(cues), filename: part.filename! },
        });
        if (!date) skipped.push(`${part.filename}: stored, but no meeting date in its name or subject, so it is not attached to a meeting`);
      }
      if (!body.html) continue; // a caption-only email: its file is stored above
      const meeting = meetingFromNotice(subject, body.html, (config.meetings as MeetingRule[] | undefined) ?? [], received);
      items.push({
        ...(meeting ? { meeting } : {}),
        url: `https://mail.google.com/mail/#all/${id}`,
        title: subject,
        kind: kindFor(subject, str(config, "kind", "PUBLIC_NOTICE") as DocumentKind),
        publishedAt: received,
        // Shared-file links are repeated as plain text so they survive text extraction.
        inline: { mimeType: "text/html", body: `<h1>${subject.replace(/</g, "&lt;")}</h1>\n${body.html}${linksNote(body.html)}` },
      });
    }
    return {
      items,
      httpStatus: 200,
      note: skipped.length ? `${skipped.length} message(s) skipped: ${skipped.slice(0, 3).join("; ")}` : undefined,
    };
  },
};

// Daily briefing: built for the America/New_York date, validated, then sent
// once. Vercel Cron calls at 12:00 and 13:00 UTC; only the call that falls in
// the 8 AM Eastern hour proceeds, so DST needs no schedule change.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { deliverOnce } from "@/lib/email/deliver";
import { emailConfig } from "@/lib/email/provider";
import { gmailCredential, grantExpiry } from "@/lib/google/oauth";
import { bodyLabel } from "@/lib/meetings/labels";
import { easternDate, formatEastern, isBriefingHour } from "@/lib/time/eastern";
import { itemDates } from "@/lib/time/item-dates";
import { formatTimestamp } from "@/lib/transcripts/segments";
import { CONCORD_ORG, CONCORD_SCOPE_KEY, OTHER_CITIES, touchesHarrisburgOrCounty } from "./run-helpers";
export { CONCORD_SCOPE_KEY } from "./run-helpers";
import { composeBriefing, sectionFor, validateBriefing, type BriefingEntry, type BriefingInput } from "./compose";

export function appUrl(): string {
  return process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
}

export async function runBriefing(opts: { now?: Date; force?: boolean } = {}) {
  const now = opts.now ?? new Date();
  if (!opts.force && !isBriefingHour(now)) return { status: "skipped", reason: "not 8 AM Eastern" };
  const date = easternDate(now);

  const existing = await db.briefing.findUnique({ where: { briefingDate: date } });
  if (existing?.status === "SENT") return { status: "skipped", reason: `briefing ${date} already sent` };

  const previous = await db.briefing.findFirst({ where: { status: "SENT", isTest: false, briefingDate: { lt: date } }, orderBy: { briefingDate: "desc" } });
  const periodStart = previous?.periodEnd ?? new Date(now.getTime() - 24 * 3600_000);
  const periodEnd = now;

  const input = await buildBriefingInput(date, now, periodStart, periodEnd);
  const entries = input.items;
  const cred = await gmailCredential();
  const expiry = cred && !cred.revokedAt ? grantExpiry(cred) : null;
  if (expiry && expiry.getTime() - now.getTime() < 2.5 * 86400_000) {
    input.notices = [
      ...(input.notices ?? []),
      `Gmail sending permission was granted ${formatEastern(cred!.grantedAt)}, while the Google app was in Testing status, so Google ends it around ${formatEastern(expiry)} and briefings will stop. Click Reconnect Gmail in Settings once; the app is now published, so the new permission does not expire.`,
    ];
  }
  const errors = validateBriefing(input);
  const content = composeBriefing(input);

  const briefing = await db.briefing.upsert({
    where: { briefingDate: date },
    update: { periodStart, periodEnd, subject: content.subject, html: content.html, text: content.text, status: errors.length ? "VALIDATION_FAILED" : "READY", validationErrors: errors.length ? errors : undefined },
    create: { briefingDate: date, periodStart, periodEnd, subject: content.subject, html: content.html, text: content.text, status: errors.length ? "VALIDATION_FAILED" : "READY", validationErrors: errors.length ? errors : undefined },
  });
  await db.briefingItem.deleteMany({ where: { briefingId: briefing.id } });
  if (entries.length) {
    await db.briefingItem.createMany({ data: entries.map((e, position) => ({ briefingId: briefing.id, intelligenceItemId: e.id, section: sectionFor(e), position })) });
  }
  if (errors.length) return { status: "validation_failed", date, errors };

  const cfg = await emailConfig();
  if (!cfg) {
    const reason = cred?.revokedAt ? "Gmail permission expired or revoked; reconnect in Settings" : "email not configured";
    await db.briefing.update({ where: { id: briefing.id }, data: { validationErrors: [`not sent: ${reason}`] } });
    return { status: "ready_not_sent", date, reason };
  }
  try {
    const r = await deliverOnce(cfg, `briefing:${date}`, content, { briefingId: briefing.id });
    await db.briefing.update({ where: { id: briefing.id }, data: { status: "SENT", sentAt: new Date() } });
    return { status: r, date, items: entries.length };
  } catch (err) {
    await db.briefing.update({ where: { id: briefing.id }, data: { status: "FAILED", validationErrors: [`send: ${(err as Error).message}`] as Prisma.InputJsonValue } });
    throw err;
  }
}

const BACKFILL_DAYS = 14;

export async function buildBriefingInput(date: string, now: Date, periodStart: Date, periodEnd: Date): Promise<BriefingInput> {
  // New analysis of recent publications only: a backfill of months-old records
  // (e.g. a year of archived minutes) stays in the feed, not the briefing.
  const recent = { isTest: false, createdAt: { gt: periodStart, lte: periodEnd }, publishedAt: { gte: new Date(periodStart.getTime() - BACKFILL_DAYS * 86400_000) } };
  const fromOrgs = (slugs: string[]) => ({ sources: { some: { isPrimary: true, document: { source: { organization: { slug: { in: slugs } } } } } } });
  const otherOrgs = OTHER_CITIES.map((c) => c.org);
  const smallTowns = otherOrgs.filter((o) => o !== CONCORD_ORG);
  const fromConcord = fromOrgs([CONCORD_ORG]);
  const include = {
    areas: { select: { area: { select: { slug: true } } } },
    sources: { where: { isPrimary: true }, include: { document: { select: { title: true, canonicalUrl: true, firstSeenAt: true, meeting: { select: { startsAt: true } }, source: { select: { organization: { select: { slug: true } } } } } } } },
  } as const;
  const concordScope = (await db.appSetting.findUnique({ where: { key: CONCORD_SCOPE_KEY } }))?.value === "relevant" ? "relevant" : "all";
  const [localItems, concordItems, townItems, upcoming, sources, meetings, lastMonitor, votes] = await Promise.all([
    db.intelligenceItem.findMany({ where: { ...recent, NOT: fromOrgs(otherOrgs) }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }], take: 45, include }),
    // Other cities have their own sections and caps, so their volume never crowds out Harrisburg.
    db.intelligenceItem.findMany({ where: { ...recent, ...fromConcord }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }], take: 15, include }),
    db.intelligenceItem.findMany({ where: { ...recent, ...fromOrgs(smallTowns) }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }], take: 15, include }),
    db.intelligenceItem.findMany({
      where: { isTest: false, eventAt: { gte: now, lte: new Date(now.getTime() + 7 * 86400_000) } },
      orderBy: { eventAt: "asc" },
      take: 15,
      select: { headline: true, eventAt: true },
    }),
    db.source.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { name: true, monitoringStatus: true, lastSuccessAt: true, checks: { orderBy: { startedAt: "desc" }, take: 1, select: { errorMessage: true } } } }),
    // Recently held meetings first recorded in this period (backfill of older ones stays on the Meetings page).
    db.meeting.findMany({
      where: { isTest: false, createdAt: { gt: periodStart, lte: periodEnd }, startsAt: { gte: new Date(now.getTime() - 14 * 86400_000), lte: now } },
      orderBy: { startsAt: "desc" },
      take: 10,
      select: { id: true, body: true, title: true, startsAt: true, organization: { select: { slug: true } } },
    }),
    db.processingJob.findFirst({ where: { type: "monitor", status: "SUCCEEDED" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } }),
    // Motions read from transcripts in this period, for recently held meetings only.
    db.transcriptMotion.findMany({
      where: { createdAt: { gt: periodStart, lte: periodEnd }, meeting: { isTest: false, startsAt: { gte: new Date(now.getTime() - BACKFILL_DAYS * 86400_000), lte: now } } },
      orderBy: [{ meeting: { startsAt: "asc" } }, { startSec: "asc" }],
      take: 30,
      select: { startSec: true, result: true, motionText: true, meeting: { select: { id: true, body: true, startsAt: true, organization: { select: { slug: true } } } } },
    }),
  ]);

  const cityName = new Map(OTHER_CITIES.map((c) => [c.org, c.name]));
  const orgOf = (i: (typeof localItems)[number]) => i.sources[0]?.document.source.organization.slug ?? "";
  const rank = (i: (typeof localItems)[number]) => OTHER_CITIES.findIndex((c) => c.org === orgOf(i));
  const kept = [...concordItems, ...townItems]
    .filter((i) => concordScope === "all" || touchesHarrisburgOrCounty(i))
    .sort((a, b) => rank(a) - rank(b));
  const items = [...localItems, ...kept];
  const entries: BriefingEntry[] = items.map((i) => ({
    jurisdiction: cityName.get(orgOf(i)),
    id: i.id,
    headline: i.headline,
    priority: i.priority,
    category: i.category,
    evidenceType: i.evidenceType,
    whatHappened: i.whatHappened,
    quote: i.sources[0]?.excerpt ?? null,
    whyItMatters: i.whyItMatters,
    sourceTitle: i.sources[0]?.document.title ?? null,
    sourceUrl: i.sources[0]?.document.canonicalUrl ?? null,
    dates: itemDates({ meetingAt: i.sources[0]?.document.meeting?.startsAt, publishedAt: i.publishedAt, foundAt: i.sources[0]?.document.firstSeenAt }),
    isTest: i.isTest,
  }));
  const notices: string[] = [];
  const lastRun = lastMonitor?.finishedAt;
  if (!lastRun || now.getTime() - lastRun.getTime() > 3 * 3600_000) {
    notices.push(`Source monitoring has not completed a run since ${lastRun ? formatEastern(lastRun) : "it was set up"}. New developments may be missing from this briefing.`);
  }
  return {
    date,
    appUrl: appUrl(),
    items: entries,
    notices,
    votes: votes.map((v) => ({
      date: easternDate(v.meeting.startsAt),
      body: bodyLabel(v.meeting.body, v.meeting.organization.slug),
      at: formatTimestamp(v.startSec),
      result: v.result,
      motion: v.motionText.length > 300 ? `${v.motionText.slice(0, 300)}…` : v.motionText,
      url: `${appUrl()}/meetings/${v.meeting.id}#t${v.startSec}`,
    })),
    meetings: meetings.map((m) => ({ date: easternDate(m.startsAt), body: bodyLabel(m.body, m.organization.slug), title: m.title, url: `${appUrl()}/meetings/${m.id}` })),
    upcoming: upcoming.map((u) => ({ when: formatEastern(u.eventAt!), headline: u.headline })),
    sources: sources.map((s) => ({ name: s.name, status: s.monitoringStatus, lastSuccessAt: s.lastSuccessAt, note: s.monitoringStatus === "MONITORED" ? null : (s.checks[0]?.errorMessage ?? null) })),
  };
}

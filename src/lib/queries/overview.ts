import "server-only";
import { db } from "@/lib/db";

const PROD = { isTest: false } as const;

export async function getOverview(now = new Date()) {
  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const [
    sourceStatus,
    lastMonitorJob,
    lastBriefing,
    latestItems,
    priorityItems,
    activeIssues,
    changedIssues,
    upcomingMeetings,
    upcomingHearings,
    failedJobs,
  ] = await Promise.all([
    db.source.groupBy({ by: ["monitoringStatus"], where: { active: true }, _count: true }),
    db.processingJob.findFirst({ where: { type: "monitor" }, orderBy: { createdAt: "desc" } }),
    db.briefing.findFirst({ where: PROD, orderBy: { briefingDate: "desc" } }),
    db.intelligenceItem.findMany({ where: PROD, orderBy: { createdAt: "desc" }, take: 6, include: { organization: true } }),
    db.intelligenceItem.findMany({
      where: { ...PROD, priority: { in: ["CRITICAL", "HIGH"] }, createdAt: { gte: weekAgo } },
      orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
      take: 6,
    }),
    db.issue.count({ where: { ...PROD, finalDisposition: null } }),
    db.issue.findMany({ where: { ...PROD, lastUpdatedAt: { gte: weekAgo } }, orderBy: { lastUpdatedAt: "desc" }, take: 5 }),
    db.meeting.findMany({ where: { isTest: false, startsAt: { gte: now }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 5, include: { organization: true } }),
    db.agendaItem.findMany({
      where: { isPublicHearing: true, meeting: { isTest: false, startsAt: { gte: now } } },
      orderBy: { meeting: { startsAt: "asc" } },
      take: 5,
      include: { meeting: true },
    }),
    db.processingJob.count({ where: { status: { in: ["FAILED", "ABANDONED"] }, createdAt: { gte: weekAgo } } }),
  ]);

  const statusCounts = Object.fromEntries(sourceStatus.map((s) => [s.monitoringStatus, s._count])) as Record<string, number>;
  const totalActive = sourceStatus.reduce((n, s) => n + s._count, 0);

  return {
    sources: { totalActive, statusCounts },
    lastMonitorJob,
    lastBriefing,
    latestItems,
    priorityItems,
    activeIssues,
    changedIssues,
    upcomingMeetings,
    upcomingHearings,
    failedJobs,
  };
}

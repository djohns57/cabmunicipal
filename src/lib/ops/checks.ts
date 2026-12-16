// Operational self-checks (Phase 7). Run after each analyze cron. Each problem
// emails the owner at most once per Eastern day (`ops:<date>:<check>`), so a
// silent failure (stalled monitor, briefing not sent, jobs exhausting retries)
// does not go unnoticed. No alert for quiet periods: few new documents is normal.
import "server-only";
import { db } from "@/lib/db";
import { deliverOnce } from "@/lib/email/deliver";
import { emailConfig } from "@/lib/email/provider";
import { easternDate, easternHour, formatEastern } from "@/lib/time/eastern";
import { opsProblems, type OpsSnapshot } from "./rules";

export async function snapshot(now: Date): Promise<OpsSnapshot> {
  const today = easternDate(now);
  const [monitor, analyze, briefing, failedJobs, earlier] = await Promise.all([
    db.processingJob.findFirst({ where: { type: "monitor", status: "SUCCEEDED" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } }),
    db.processingJob.findFirst({ where: { type: "analyze", status: "SUCCEEDED" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } }),
    db.briefing.findUnique({ where: { briefingDate: today }, select: { status: true, validationErrors: true } }),
    db.processingJob.count({ where: { status: "FAILED", attempts: { gte: 3 }, finishedAt: { gte: new Date(now.getTime() - 86_400_000) } } }),
    db.briefing.count({ where: { briefingDate: { lt: today }, isTest: false } }),
  ]);
  return {
    now,
    easternHour: easternHour(now),
    lastMonitorSuccess: monitor?.finishedAt ?? null,
    lastAnalyzeSuccess: analyze?.finishedAt ?? null,
    briefing: briefing ? { status: briefing.status, errors: (briefing.validationErrors as string[] | null) ?? [] } : null,
    exhaustedJobs24h: failedJobs,
    anyEarlierBriefing: earlier > 0,
  };
}

export async function runOpsChecks(now = new Date()): Promise<{ problems: string[]; emailed: string[] }> {
  const problems = opsProblems(await snapshot(now));
  const emailed: string[] = [];
  if (!problems.length) return { problems: [], emailed };
  const cfg = await emailConfig();
  if (!cfg) return { problems: problems.map((p) => p.message), emailed };
  const day = easternDate(now);
  for (const p of problems) {
    const text = `${p.message}\n\nChecked ${formatEastern(now)}. Details are on the Sources and Briefings pages of the dashboard.`;
    const r = await deliverOnce(cfg, `ops:${day}:${p.key}`, {
      subject: `Municipal intelligence: ${p.title}`,
      text,
      html: `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`,
    }, {}).catch(() => "error" as const);
    if (r === "sent") emailed.push(p.key);
  }
  return { problems: problems.map((p) => p.message), emailed };
}

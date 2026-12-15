import type { CheckOutcome, MonitoringStatus } from "@/generated/prisma/client";

export const FAILING_AFTER = 3;

export function isSuccess(outcome: CheckOutcome): boolean {
  return outcome === "SUCCESS_CHANGED" || outcome === "SUCCESS_NO_CHANGE";
}

/**
 * Monitoring status after a check. A source is MONITORED only after a
 * recorded success. Access blocks (robots.txt, bot protection) and sources
 * that have never succeeded go straight to FAILING; transient failures on a
 * previously healthy source degrade first.
 */
export function nextMonitoringState(
  outcome: CheckOutcome,
  prev: { consecutiveFailures: number; lastSuccessAt: Date | null },
): { status: MonitoringStatus; consecutiveFailures: number } {
  if (isSuccess(outcome)) return { status: "MONITORED", consecutiveFailures: 0 };
  const failures = prev.consecutiveFailures + 1;
  if (outcome !== "FAILED" || !prev.lastSuccessAt || failures >= FAILING_AFTER) {
    return { status: "FAILING", consecutiveFailures: failures };
  }
  return { status: "DEGRADED", consecutiveFailures: failures };
}

export function isDue(
  source: { lastCheckedAt: Date | null; checkIntervalMinutes: number },
  now: Date,
): boolean {
  if (!source.lastCheckedAt) return true;
  // 2-minute grace so a 15-minute cron does not skip a 30-minute source.
  return now.getTime() - source.lastCheckedAt.getTime() >= (source.checkIntervalMinutes - 2) * 60_000;
}

/** 15-minute UTC slot; a retried cron invocation reuses the same job key. */
export function monitorSlot(now: Date): string {
  const d = new Date(now);
  d.setUTCMinutes(Math.floor(d.getUTCMinutes() / 15) * 15, 0, 0);
  return d.toISOString().slice(0, 16);
}

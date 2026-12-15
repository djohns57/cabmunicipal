import { StatusDot } from "./ui";

const TONE = { MONITORED: "good", DEGRADED: "warn", FAILING: "bad", NOT_IMPLEMENTED: "idle", DISABLED: "idle" } as const;
const OUTCOME: Record<string, string> = {
  SUCCESS_NO_CHANGE: "OK, no change",
  SUCCESS_CHANGED: "OK, changes found",
  FAILED: "Failed",
  BLOCKED_BY_ROBOTS: "Blocked by robots.txt",
  INACCESSIBLE: "Access blocked",
};

export function label(v: string) {
  return v.replaceAll("_", " ").toLowerCase();
}

export function outcomeLabel(outcome: string | null) {
  return outcome ? (OUTCOME[outcome] ?? label(outcome)) : "Running";
}

export function MonitoringBadge({ status, active = true }: { status: keyof typeof TONE; active?: boolean }) {
  return (
    <span className="flex items-center gap-2 capitalize">
      <StatusDot tone={active ? TONE[status] : "idle"} /> {active ? label(status) : "inactive"}
    </span>
  );
}

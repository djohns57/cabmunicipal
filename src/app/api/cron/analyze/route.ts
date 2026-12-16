import { NextResponse, type NextRequest } from "next/server";
import { runAlerts } from "@/lib/alerts/run";
import { runAnalysis } from "@/lib/analysis/analyze";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { runOpsChecks } from "@/lib/ops/checks";
import { runTracking } from "@/lib/issues/track";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Vercel Cron, every 15 minutes offset from the monitor: analyze newly
// collected document versions, link the items to issues, then send critical alerts.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const analysis = await runAnalysis();
  const tracking = await runTracking({ budgetMs: 50_000 });
  const alerts = await runAlerts();
  const ops = await runOpsChecks().catch((e) => ({ error: String(e) }));
  return NextResponse.json({ analysis, tracking, alerts, ops });
}

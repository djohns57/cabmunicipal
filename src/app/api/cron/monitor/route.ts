import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { runMonitor } from "@/lib/sources/monitor";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Vercel Cron calls this every 15 minutes with `Authorization: Bearer CRON_SECRET`.
// ?source=slug[,slug] checks only those sources now (manual verification run).
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const only = req.nextUrl.searchParams.get("source")?.split(",").filter(Boolean);
  const force = req.nextUrl.searchParams.get("force") === "1";
  const result = await runMonitor({ only, force });
  if (result.status === "completed" && (only?.length || force)) {
    await audit({ actor: "cron", action: "monitor.manual_run", details: { only: only ?? null, force, jobKey: result.jobKey } });
  }
  return NextResponse.json(result);
}

import { NextResponse, type NextRequest } from "next/server";
import { runAnalysis } from "@/lib/analysis/analyze";
import { isAuthorizedCron } from "@/lib/auth/cron";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Vercel Cron, every 15 minutes offset from the monitor. Analyzes newly
// collected document versions; each version is analyzed once.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runAnalysis());
}

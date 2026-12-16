import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { runBriefing } from "@/lib/briefing/run";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

// Vercel Cron at 12:00 and 13:00 UTC; the run inside 8 AM Eastern proceeds.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runBriefing({ force: req.nextUrl.searchParams.get("force") === "1" }));
}

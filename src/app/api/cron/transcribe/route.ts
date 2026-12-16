import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { runTranscription } from "@/lib/transcripts/run";

export const maxDuration = 800;
export const dynamic = "force-dynamic";

// Hourly at :45. Each run transcribes 20-minute windows until ~11 minutes are used.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runTranscription({ budgetMs: 660_000 }));
}

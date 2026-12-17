import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { runMeetingRecords } from "@/lib/meetings/records";
import { runTranscription } from "@/lib/transcripts/run";

export const maxDuration = 800;
export const dynamic = "force-dynamic";

// Hourly at :45. Transcribes 20-minute recording windows, then reads meeting
// records: OCR of scanned agendas/minutes and agenda items with outcomes.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const started = Date.now();
  const transcription = await runTranscription({ budgetMs: 420_000 });
  const records = await runMeetingRecords({ budgetMs: 740_000 - (Date.now() - started) }).catch((e) => ({ error: String(e) }));
  return NextResponse.json({ transcription, records });
}

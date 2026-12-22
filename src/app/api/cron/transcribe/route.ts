import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/auth/cron";
import { runMeetingRecords } from "@/lib/meetings/records";
import { runTranscription } from "@/lib/transcripts/run";
import { runTranscriptMotions } from "@/lib/transcripts/motions";
import { runYoutubeCaptions } from "@/lib/transcripts/yt-captions";

export const maxDuration = 800;
export const dynamic = "force-dynamic";

// At :05, :25 and :45. Transcribes 20-minute recording windows, reads motions
// and votes from finished transcripts, then reads meeting records: OCR of scanned agendas/minutes and agenda items with outcomes.
export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const started = Date.now();
  // Third-party YouTube captions (a few quick requests, at most 10 a day).
  const captions = await runYoutubeCaptions().catch((e) => ({ error: String(e) }));
  const transcription = await runTranscription({ budgetMs: 420_000 });
  // Motions first: a finished transcript is read within one run (about a minute per meeting).
  const motions = await runTranscriptMotions({ budgetMs: 740_000 - (Date.now() - started) }).catch((e) => ({ error: String(e) }));
  const records = await runMeetingRecords({ budgetMs: 740_000 - (Date.now() - started) }).catch((e) => ({ error: String(e) }));
  return NextResponse.json({ captions, transcription, motions, records });
}

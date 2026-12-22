// Third-party YouTube caption transcripts from youtube-transcript.ai (approved by
// Derek 2026-12-22 as an interim source until the town or county provide files).
// The key is the YT_TRANSCRIPT_API_KEY environment variable (never in code or the DB).
// Each request is a ProcessingJob "ytcap:<videoId>:<offset>", so a retried cron run
// never repeats a request, and at most YT_TRANSCRIPT_DAILY (default 10) run per UTC day.
import "server-only";
import { db } from "@/lib/db";
import { nextOffset, parseServiceTranscript, stripContinuation, youtubeId } from "./yt-captions-parse";

const ENDPOINT = "https://youtube-transcript.ai/mcp";
export const YT_CAPTIONS_PROVIDER = "youtube-transcript.ai";
const MAX_PARTS = 6;

export function ytCaptionsConfigured(): boolean {
  return Boolean(process.env.YT_TRANSCRIPT_API_KEY);
}

export function ytCaptionsDailyLimit(): number {
  return Number(process.env.YT_TRANSCRIPT_DAILY ?? 10);
}

type CallResult = { ok: true; text: string } | { ok: false; error: string; permanent: boolean };

async function callTranscript(video: string, offset: number): Promise<CallResult> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${process.env.YT_TRANSCRIPT_API_KEY}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_youtube_transcript", arguments: offset ? { video, offset } : { video } } }),
    signal: AbortSignal.timeout(60_000),
  });
  if (res.status === 429) return { ok: false, error: "Rate limited by youtube-transcript.ai (429)", permanent: false };
  if (!res.ok) return { ok: false, error: `youtube-transcript.ai HTTP ${res.status}`, permanent: false };
  const raw = await res.text();
  // The server answers JSON; tolerate an SSE "data:" frame too.
  const json = JSON.parse(raw.startsWith("{") ? raw : (raw.split("\n").find((l) => l.startsWith("data:")) ?? "data:{}").slice(5)) as {
    result?: { isError?: boolean; content?: { type: string; text?: string }[] };
    error?: { message?: string };
  };
  const text = (json.result?.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
  if (json.error) return { ok: false, error: `youtube-transcript.ai: ${json.error.message ?? "error"}`, permanent: false };
  if (json.result?.isError) {
    const quota = /limit|quota|requests a day|upgrade/i.test(text);
    return { ok: false, error: `youtube-transcript.ai: ${text.slice(0, 300)}`, permanent: !quota && /no (captions|transcript)|unavailable|disabled|not found|private/i.test(text) };
  }
  if (!text.trim()) return { ok: false, error: "youtube-transcript.ai returned no text", permanent: true };
  return { ok: true, text };
}

export type YtCaptionsResult = { requests: number; transcripts: number; noCaptions: number; skipped?: string; errors: string[] };

export async function runYoutubeCaptions(now = new Date()): Promise<YtCaptionsResult> {
  const result: YtCaptionsResult = { requests: 0, transcripts: 0, noCaptions: 0, errors: [] };
  if (!ytCaptionsConfigured()) return { ...result, skipped: "YT_TRANSCRIPT_API_KEY not set" };
  const dayStart = new Date(now.toISOString().slice(0, 10) + "T00:00:00Z");
  let left = ytCaptionsDailyLimit() - (await db.processingJob.count({ where: { type: "ytcap", startedAt: { gte: dayStart } } }));
  if (left <= 0) return { ...result, skipped: "daily request limit reached" };

  // Newest meetings first; skip any meeting that already has a transcript or a caption attempt.
  const meetings = await db.meeting.findMany({
    where: {
      isTest: false,
      videoUrl: { contains: "youtube.com/watch" },
      startsAt: { lte: now },
      transcripts: { none: { OR: [{ status: "COMPLETE" }, { provider: YT_CAPTIONS_PROVIDER }] } },
    },
    orderBy: { startsAt: "desc" },
    take: 10,
    select: { id: true, videoUrl: true },
  });

  for (const m of meetings) {
    if (left <= 0) break;
    const video = youtubeId(m.videoUrl!);
    if (!video) continue;
    const parts: string[] = [];
    let offset = 0;
    let failure: { error: string; permanent: boolean } | null = null;
    for (let i = 0; i < MAX_PARTS; i++) {
      const key = `ytcap:${video}:${offset}`;
      const prior = await db.processingJob.findUnique({ where: { idempotencyKey: key } });
      let text: string;
      if (prior?.status === "SUCCEEDED") {
        text = String((prior.result as { text?: string } | null)?.text ?? "");
      } else {
        if (prior?.status === "FAILED" && prior.startedAt && prior.startedAt >= dayStart) {
          failure = { error: `tried today: ${prior.lastError ?? "failed"}`, permanent: false };
          break; // one try per request per day, so the daily count stays exact
        }
        if (left <= 0) {
          failure = { error: "waiting for tomorrow's requests", permanent: false };
          break;
        }
        const job = await db.processingJob.upsert({ where: { idempotencyKey: key }, update: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date() }, create: { type: "ytcap", idempotencyKey: key, status: "RUNNING", attempts: 1, startedAt: new Date(), payload: { video, offset, meetingId: m.id } } });
        left--;
        result.requests++;
        const r = await callTranscript(video, offset).catch((e) => ({ ok: false as const, error: String((e as Error).message ?? e), permanent: false }));
        if (!r.ok) {
          await db.processingJob.update({ where: { id: job.id }, data: { status: "FAILED", finishedAt: new Date(), lastError: r.error.slice(0, 2000) } });
          failure = r;
          break;
        }
        await db.processingJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", finishedAt: new Date(), result: { text: r.text, chars: r.text.length } } });
        text = r.text;
      }
      const next = nextOffset(text);
      parts.push(next ? stripContinuation(text) : text);
      if (!next || next <= offset) break;
      offset = next;
    }

    if (failure && !failure.permanent) {
      result.errors.push(`${video}: ${failure.error}`);
      if (/rate limited|limit|quota/i.test(failure.error)) break;
      continue; // retried on a later run (or tomorrow)
    }
    const parsed = failure ? null : parseServiceTranscript(parts.join("\n"));
    const ok = parsed && parsed.segments.length > 0;
    const model = parsed?.timed === false ? "imported-text" : "youtube-captions";
    await db.transcript.upsert({
      where: { meetingId_recordingUrl_model: { meetingId: m.id, recordingUrl: m.videoUrl!, model } },
      update: {},
      create: {
        meetingId: m.id,
        recordingUrl: m.videoUrl!,
        model,
        provider: YT_CAPTIONS_PROVIDER,
        origin: "third-party-captions",
        status: ok ? "COMPLETE" : "FAILED",
        segments: ok ? parsed!.segments : undefined,
        durationSec: ok && parsed!.timed ? Math.ceil(parsed!.segments[parsed!.segments.length - 1].end) : null,
        error: ok ? null : (failure?.error ?? "No caption text found").slice(0, 500),
      },
    });
    if (ok) result.transcripts++;
    else result.noCaptions++;
  }
  return result;
}

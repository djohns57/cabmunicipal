// Meeting transcription for county-hosted video files (Phase 6). Owner chose
// (2026-12-16) to transcribe Board of Education recordings now; YouTube video is
// never downloaded. Retry-safe: one transcript per (meeting, recording, model),
// one job per 20-minute window (`transcribe:<transcriptId>:<start>`), and a
// window's segments replace any earlier copy. Speakers are never identified.
import "server-only";
import { experimental_transcribe as transcribe, gateway } from "ai";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { PoliteFetcher } from "@/lib/sources/fetcher";
import { extractWindow, probeDuration, startRangeProxy } from "./audio";
import { isTranscribable } from "./eligible";
import { signedReadUrl } from "@/lib/storage/recordings";
import { mergeWindow, toRecordingSegments, WINDOW_SEC, windowStarts, type Segment } from "./segments";

const SINCE_DAYS = 45; // backfill limit for older recordings
const MAX_MINUTES_PER_DAY = Number(process.env.TRANSCRIBE_MAX_MINUTES_PER_DAY ?? 360); // ~$2/day cap
const PER_WINDOW_MS = 150_000; // don't start a window with less time than this left

export function transcriptionModel(): string {
  return process.env.TRANSCRIBE_MODEL || "openai/whisper-1";
}

export type TranscribeRunResult = {
  windowsDone: number;
  completed: string[];
  failed: { meetingId: string; error: string }[];
  skipped?: string;
};

export const GLOSSARY_KEY = "transcribe.glossary";

/** The owner's spelling list, sent to the model as a prompt (names, streets, projects). */
export async function glossaryPrompt(): Promise<string | undefined> {
  const row = await db.appSetting.findUnique({ where: { key: GLOSSARY_KEY } });
  const words = row?.value.split(/[\n,]+/).map((w) => w.trim()).filter(Boolean) ?? [];
  // Whisper reads only the last ~224 tokens of a prompt; keep it short.
  return words.length ? `Harrisburg and Cabarrus County, North Carolina government meeting. ${words.join(", ")}`.slice(0, 800) : undefined;
}

type Ctx = { started: number; budget: number; model: string; minutesLeft: number; prompt?: string; result: TranscribeRunResult };

export async function runTranscription(opts: { budgetMs?: number; now?: Date } = {}): Promise<TranscribeRunResult> {
  const started = Date.now();
  const budget = opts.budgetMs ?? 600_000;
  const now = opts.now ?? new Date();
  const model = transcriptionModel();
  const result: TranscribeRunResult = { windowsDone: 0, completed: [], failed: [] };

  const doneToday = await db.processingJob.count({
    where: { type: "transcribe-window", status: "SUCCEEDED", finishedAt: { gte: new Date(now.getTime() - 86_400_000) } },
  });
  const ctx: Ctx = { started, budget, model, minutesLeft: MAX_MINUTES_PER_DAY - doneToday * (WINDOW_SEC / 60), prompt: await glossaryPrompt(), result };
  if (ctx.minutesLeft <= 0) return { ...result, skipped: `daily cap of ${MAX_MINUTES_PER_DAY} audio minutes reached` };

  // 1. Recordings the owner uploaded (oldest first).
  const uploads = await db.transcript.findMany({ where: { origin: "upload", status: "PENDING" }, orderBy: { createdAt: "asc" } });
  for (const t of uploads) {
    if (Date.now() - started > budget - PER_WINDOW_MS || ctx.minutesLeft <= 0) return result;
    let readUrl: string;
    try {
      readUrl = await signedReadUrl(t.recordingUrl);
    } catch (err) {
      await db.transcript.update({ where: { id: t.id }, data: { error: String((err as Error).message ?? err).slice(0, 1000) } });
      result.failed.push({ meetingId: t.meetingId, error: "could not read the uploaded recording" });
      continue;
    }
    await transcribeOne(t, readUrl, ctx);
  }

  // 2. Official county-hosted video files.
  const meetings = await db.meeting.findMany({
    where: { isTest: false, videoUrl: { not: null }, startsAt: { gte: new Date(now.getTime() - SINCE_DAYS * 86_400_000) } },
    orderBy: { startsAt: "desc" },
    include: { transcripts: { where: { model } } },
  });
  const fetcher = new PoliteFetcher();

  for (const m of meetings) {
    if (!isTranscribable(m.videoUrl)) continue;
    const existing = m.transcripts.find((t) => t.recordingUrl === m.videoUrl);
    if (existing && existing.status !== "PENDING") continue;
    if (Date.now() - started > budget - PER_WINDOW_MS || ctx.minutesLeft <= 0) break;

    const transcript =
      existing ??
      (await db.transcript.upsert({
        where: { meetingId_recordingUrl_model: { meetingId: m.id, recordingUrl: m.videoUrl!, model } },
        update: {},
        create: { meetingId: m.id, recordingUrl: m.videoUrl!, provider: "vercel-ai-gateway", model, status: "PENDING" },
      }));

    if (!(await fetcher.allowed(m.videoUrl!))) {
      await db.transcript.update({ where: { id: transcript.id }, data: { status: "FAILED", error: "robots.txt disallows this recording" } });
      result.failed.push({ meetingId: m.id, error: "robots.txt disallows" });
      continue;
    }
    await transcribeOne(transcript, m.videoUrl!, ctx);
  }
  return result;
}

type TranscriptRow = { id: string; meetingId: string; durationSec: number | null; model: string };

/** Transcribes the remaining 20-minute windows of one recording, within the run's budget. */
async function transcribeOne(transcript: TranscriptRow, readUrl: string, ctx: Ctx) {
  const { result } = ctx;
  const m = { id: transcript.meetingId };
  const proxy = await startRangeProxy(readUrl);
  try {
    let duration = transcript.durationSec;
    if (!duration) {
      duration = Math.ceil(await probeDuration(proxy.url));
      await db.transcript.update({ where: { id: transcript.id }, data: { durationSec: duration } });
    }
    const starts = windowStarts(duration);
    let allDone = true;
    for (const start of starts) {
      const key = `transcribe:${transcript.id}:${start}`;
      const job = await claimWindow(key, transcript.id, start);
      if (job === "done") continue;
      if (job === "exhausted") {
        await db.transcript.update({ where: { id: transcript.id }, data: { status: "FAILED", error: `Window at ${start}s failed 3 times` } });
        result.failed.push({ meetingId: m.id, error: `window ${start}s failed 3 times` });
        allDone = false;
        break;
      }
      if (job === "busy" || Date.now() - ctx.started > ctx.budget - PER_WINDOW_MS || ctx.minutesLeft <= 0) {
        allDone = false;
        if (job !== "busy") await db.processingJob.update({ where: { idempotencyKey: key }, data: { status: "QUEUED", attempts: { decrement: 1 } } });
        break;
      }
      try {
        const len = Math.min(WINDOW_SEC, duration - start);
        const audio = await extractWindow(proxy.url, start, len);
        const res = await transcribe({
          model: gateway.transcription(transcript.model),
          audio,
          providerOptions: { openai: { timestampGranularities: ["segment"], ...(ctx.prompt ? { prompt: ctx.prompt } : {}) } },
          abortSignal: AbortSignal.timeout(180_000),
        });
        const segs = toRecordingSegments(res.segments ?? [], res.text ?? "", start, len);
        await saveWindow(transcript.id, start, len, segs, res.language);
        await db.transcript.update({ where: { id: transcript.id }, data: { billedSeconds: { increment: Math.ceil(len) } } });
        await db.processingJob.update({ where: { idempotencyKey: key }, data: { status: "SUCCEEDED", finishedAt: new Date() } });
        result.windowsDone++;
        ctx.minutesLeft -= WINDOW_SEC / 60;
      } catch (err) {
        const msg = String((err as Error).message ?? err).slice(0, 1000);
        await db.processingJob.update({ where: { idempotencyKey: key }, data: { status: "FAILED", lastError: msg, finishedAt: new Date() } });
        result.failed.push({ meetingId: m.id, error: msg.slice(0, 300) });
        allDone = false;
        break;
      }
    }
    if (allDone) {
      await db.transcript.update({ where: { id: transcript.id }, data: { status: "COMPLETE", error: null } });
      result.completed.push(m.id);
    }
  } catch (err) {
    const msg = String((err as Error).message ?? err).slice(0, 1000);
    await db.transcript.update({ where: { id: transcript.id }, data: { error: msg } });
    result.failed.push({ meetingId: m.id, error: msg.slice(0, 300) });
  } finally {
    await proxy.close();
  }
}

async function claimWindow(key: string, transcriptId: string, start: number): Promise<"claimed" | "done" | "busy" | "exhausted"> {
  const job = await db.processingJob.upsert({
    where: { idempotencyKey: key },
    update: {},
    create: { type: "transcribe-window", idempotencyKey: key, status: "QUEUED", payload: { transcriptId, start } },
  });
  if (job.status === "SUCCEEDED") return "done";
  if (job.attempts >= job.maxAttempts) return "exhausted";
  const stale = job.status === "RUNNING" && job.startedAt && Date.now() - job.startedAt.getTime() > 15 * 60_000;
  if (job.status === "RUNNING" && !stale) return "busy";
  const ok = await db.processingJob.updateMany({
    where: { id: job.id, attempts: job.attempts, status: job.status },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), lastError: null },
  });
  return ok.count === 1 ? "claimed" : "busy";
}

async function saveWindow(transcriptId: string, start: number, len: number, segs: Segment[], language?: string) {
  await db.$transaction(async (tx) => {
    const t = await tx.transcript.findUniqueOrThrow({ where: { id: transcriptId }, select: { segments: true } });
    const merged = mergeWindow((t.segments as Segment[] | null) ?? [], start, len, segs);
    await tx.transcript.update({
      where: { id: transcriptId },
      data: { segments: merged as unknown as Prisma.InputJsonValue, ...(language ? { language } : {}) },
    });
  });
}

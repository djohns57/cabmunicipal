// Reads motions and votes from completed transcripts (job "motions:<transcriptId>:<promptVersion>",
// so a retried cron run never repeats work or duplicates rows).
import "server-only";
import { generateObject } from "ai";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { analysisModel } from "@/lib/analysis/analyze";
import type { Segment } from "./segments";
import { MOTIONS_PROMPT_VERSION, MOTIONS_SYSTEM_PROMPT, MotionExtraction, transcriptForPrompt, validateMotions } from "./motions-schema";

export type MotionsRunResult = { transcripts: number; motions: number; failed: string[] };

async function claim(key: string, transcriptId: string) {
  const job = await db.processingJob.upsert({ where: { idempotencyKey: key }, update: {}, create: { type: "motions", idempotencyKey: key, status: "QUEUED", payload: { transcriptId } } });
  if (job.status === "SUCCEEDED" || job.attempts >= job.maxAttempts) return null;
  const ok = await db.processingJob.updateMany({
    where: { id: job.id, attempts: job.attempts, status: { not: "SUCCEEDED" } },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), lastError: null },
  });
  return ok.count === 1 ? job : null;
}

async function motionsFor(transcriptId: string): Promise<number | null> {
  const key = `motions:${transcriptId}:${MOTIONS_PROMPT_VERSION}`;
  const job = await claim(key, transcriptId);
  if (!job) return null;
  try {
    const t = await db.transcript.findUniqueOrThrow({
      where: { id: transcriptId },
      include: { meeting: { include: { organization: true, agendaItems: { orderBy: { itemNumber: "asc" }, select: { id: true, itemNumber: true, title: true } } } } },
    });
    const segments = (t.segments as Segment[] | null) ?? [];
    // Untimed imports (plain text) work too; their motions all show time 0.
    const agenda = t.meeting.agendaItems;
    const model = analysisModel();
    const { object, usage } = await generateObject({
      model,
      schema: MotionExtraction,
      system: MOTIONS_SYSTEM_PROMPT,
      prompt: [
        `Meeting: ${t.meeting.organization.name}, ${t.meeting.title}, ${t.meeting.startsAt.toISOString().slice(0, 10)}`,
        "Agenda items (number: title):",
        ...(agenda.length ? agenda.map((a, i) => `${i + 1}: ${a.itemNumber ? `${a.itemNumber} ` : ""}${a.title}`) : ["(none known)"]),
        "Transcript lines are [seconds] text.",
        "----- BEGIN TRANSCRIPT -----",
        transcriptForPrompt(segments),
        "----- END TRANSCRIPT -----",
      ].join("\n"),
    });
    const motions = validateMotions(object.motions, segments, agenda.length);
    await db.transcriptMotion.createMany({
      skipDuplicates: true,
      data: motions.map((m, seq) => ({
        seq,
        transcriptId: t.id,
        meetingId: t.meetingId,
        agendaItemId: m.agendaIndex != null ? agenda[m.agendaIndex].id : null,
        startSec: m.startSec,
        motionText: m.motionText,
        result: m.result,
        resultText: m.resultText,
        voteText: m.voteText,
        aiModel: model,
        promptVersion: MOTIONS_PROMPT_VERSION,
      })),
    });
    await db.processingJob.update({
      where: { id: job.id },
      data: { status: "SUCCEEDED", finishedAt: new Date(), result: { returned: object.motions.length, kept: motions.length, model, promptVersion: MOTIONS_PROMPT_VERSION, usage: usage as unknown as Prisma.InputJsonValue } },
    });
    return motions.length;
  } catch (err) {
    await db.processingJob.update({ where: { id: job.id }, data: { status: "FAILED", finishedAt: new Date(), lastError: String((err as Error).message ?? err).slice(0, 2000) } });
    throw err;
  }
}

export async function runTranscriptMotions(opts: { budgetMs: number }): Promise<MotionsRunResult> {
  const started = Date.now();
  const result: MotionsRunResult = { transcripts: 0, motions: 0, failed: [] };
  const candidates = await db.transcript.findMany({
    where: { status: "COMPLETE", meeting: { isTest: false } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true },
  });
  const done = new Set(
    (
      await db.processingJob.findMany({
        where: { idempotencyKey: { in: candidates.map((c) => `motions:${c.id}:${MOTIONS_PROMPT_VERSION}`) }, OR: [{ status: "SUCCEEDED" }, { attempts: { gte: 3 } }] },
        select: { idempotencyKey: true },
      })
    ).map((j) => j.idempotencyKey),
  );
  for (const c of candidates.filter((c) => !done.has(`motions:${c.id}:${MOTIONS_PROMPT_VERSION}`)).slice(0, 3)) {
    if (opts.budgetMs - (Date.now() - started) < 150_000) break;
    try {
      const n = await motionsFor(c.id);
      if (n != null) {
        result.transcripts++;
        result.motions += n;
      }
    } catch {
      result.failed.push(c.id);
    }
  }
  return result;
}

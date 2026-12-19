// Meeting records: (1) OCR of scanned agenda/minutes PDFs from sources that
// allow it (adapterConfig.ocr), and (2) agenda items and outcomes read from the
// text of agendas and minutes that are linked to a meeting.
// Jobs are keyed "ocr:<versionId>" and "agenda:<versionId>", so a retried cron
// run never repeats work or duplicates rows.
import "server-only";
import { generateObject, generateText } from "ai";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { analysisModel } from "@/lib/analysis/analyze";
import { normalizeText, sha256 } from "@/lib/sources/extract";
import { PoliteFetcher } from "@/lib/sources/fetcher";
import { isModelRefusal } from "./ocr-guard";
import { AGENDA_PROMPT_VERSION, AGENDA_SYSTEM_PROMPT, AgendaExtraction, validateAgendaItems } from "./agenda-schema";

export const OCR_VERSION = "ocr-2";
const MAX_OCR_BYTES = 20 * 1024 * 1024;
const MAX_AGENDA_CHARS = 150_000;

type JobKey = `ocr:${string}` | `agenda:${string}`;

async function claim(key: JobKey, type: string, payload: Prisma.InputJsonValue) {
  const job = await db.processingJob.upsert({ where: { idempotencyKey: key }, update: {}, create: { type, idempotencyKey: key, status: "QUEUED", payload } });
  if (job.status === "SUCCEEDED" || job.attempts >= job.maxAttempts) return null;
  const ok = await db.processingJob.updateMany({
    where: { id: job.id, attempts: job.attempts, status: { not: "SUCCEEDED" } },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), lastError: null },
  });
  return ok.count === 1 ? job : null;
}

async function settle(id: string, err: unknown, result?: Prisma.InputJsonValue) {
  await db.processingJob.update({
    where: { id },
    data: err
      ? { status: "FAILED", finishedAt: new Date(), lastError: String((err as Error).message ?? err).slice(0, 2000) }
      : { status: "SUCCEEDED", finishedAt: new Date(), result },
  });
}

async function pending(prefix: "ocr:" | "agenda:", versionIds: string[]) {
  const done = await db.processingJob.findMany({
    where: { idempotencyKey: { in: versionIds.map((v) => prefix + v) }, OR: [{ status: "SUCCEEDED" }, { attempts: { gte: 3 } }] },
    select: { idempotencyKey: true },
  });
  const skip = new Set(done.map((d) => d.idempotencyKey));
  return versionIds.filter((v) => !skip.has(prefix + v));
}

/** Reads a scanned PDF with the AI model. The text is labeled as OCR on the version. */
async function ocrVersion(versionId: string, fetcher: PoliteFetcher): Promise<boolean> {
  const job = await claim(`ocr:${versionId}`, "ocr", { versionId });
  if (!job) return false;
  try {
    const v = await db.documentVersion.findUniqueOrThrow({ where: { id: versionId }, include: { document: true } });
    const res = await fetcher.get(v.document.canonicalUrl, "*/*", { timeoutMs: 180_000 });
    if (sha256(res.bytes) !== v.contentHash) {
      await settle(job.id, null, { skipped: "The file changed since this version was stored; the monitor will store the new version." });
      return false;
    }
    if (res.bytes.byteLength > MAX_OCR_BYTES) throw new Error(`PDF too large for OCR (${res.bytes.byteLength} bytes)`);
    // A retry (e.g. after the model declined) uses the larger fallback model.
    const model = job.attempts >= 1 ? (process.env.OCR_FALLBACK_MODEL || "openai/gpt-5") : analysisModel();
    const { text, usage } = await generateText({
      model,
      maxOutputTokens: 60_000,
      system: "You transcribe public government records for a civic archive. These are official minutes and agendas published by a county or town government; the names in them are of public officials and members of the public acting on the public record, and transcribing them is expected. Never redact, summarize or comment.",
      messages: [{
        role: "user",
        content: [
          { type: "file", data: res.bytes, mediaType: "application/pdf", filename: "document.pdf" },
          { type: "text", text: "Transcribe all text in this scanned government document exactly as printed, page by page, in reading order. Do not summarize, correct, reorder or add anything. Mark unreadable words as [illegible]. Output plain text only." },
        ],
      }],
    });
    const clean = normalizeText(text);
    if (clean.length < 40) throw new Error("OCR returned no usable text");
    if (isModelRefusal(clean)) throw new Error(`OCR model declined instead of transcribing: ${clean.slice(0, 120)}`);
    // Fills in the text of a version that had none; the stored file is unchanged.
    await db.documentVersion.update({
      where: { id: versionId },
      data: { extractionStatus: "EXTRACTED", extractedText: clean, extractionError: null, extractorVersion: `${OCR_VERSION} ${model}` },
    });
    await settle(job.id, null, { chars: clean.length, model, usage: usage as unknown as Prisma.InputJsonValue });
    return true;
  } catch (err) {
    await settle(job.id, err);
    return false;
  }
}

/** Extracts agenda items (and, from minutes, outcomes) for one document version. */
async function agendaVersion(versionId: string): Promise<number> {
  const job = await claim(`agenda:${versionId}`, "agenda", { versionId });
  if (!job) return 0;
  try {
    const v = await db.documentVersion.findUniqueOrThrow({
      where: { id: versionId },
      include: { document: { include: { source: { include: { organization: true } }, meeting: true } } },
    });
    const doc = v.document;
    if (!doc.meeting || !v.extractedText) {
      await settle(job.id, null, { skipped: "No meeting link or no text" });
      return 0;
    }
    const isMinutes = doc.kind === "MINUTES";
    const text = v.extractedText.slice(0, MAX_AGENDA_CHARS);
    const model = analysisModel();
    const { object, usage } = await generateObject({
      model,
      schema: AgendaExtraction,
      system: AGENDA_SYSTEM_PROMPT,
      prompt: [
        `Publisher: ${doc.source.organization.name}`,
        `Document: ${doc.title} (${isMinutes ? "adopted minutes" : "agenda"})`,
        `Meeting date: ${doc.meeting.startsAt.toISOString().slice(0, 10)}`,
        "----- BEGIN SOURCE TEXT -----",
        text,
        "----- END SOURCE TEXT -----",
      ].join("\n"),
    });
    const items = validateAgendaItems(object.items, text, isMinutes);
    for (const it of items) {
      const where = { meetingId_itemNumber_title: { meetingId: doc.meeting.id, itemNumber: it.itemNumber ?? "", title: it.title } };
      const data = {
        description: it.proposedAction,
        sourceDocumentId: doc.id,
        sourceExcerpt: it.excerpt,
        isPublicHearing: it.isPublicHearing,
        proposedAction: it.proposedAction,
      };
      await db.agendaItem.upsert({
        where,
        // Minutes settle the outcome; an agenda never overwrites one.
        update: isMinutes ? { ...data, outcome: it.outcome, outcomeEvidence: it.outcomeEvidence, voteSummary: it.voteSummary } : {},
        create: {
          meetingId: doc.meeting.id,
          itemNumber: it.itemNumber ?? "",
          title: it.title,
          ...data,
          outcome: it.outcome,
          outcomeEvidence: it.outcomeEvidence,
          voteSummary: it.voteSummary,
        },
      });
    }
    await settle(job.id, null, {
      returned: object.items.length,
      kept: items.length,
      withOutcome: items.filter((i) => i.outcomeEvidence).length,
      model,
      promptVersion: AGENDA_PROMPT_VERSION,
      usage: usage as unknown as Prisma.InputJsonValue,
    });
    return items.length;
  } catch (err) {
    await settle(job.id, err);
    throw err;
  }
}

export type MeetingRecordsResult = { ocr: number; agendaDocs: number; agendaItems: number; failed: string[] };

export async function runMeetingRecords(opts: { budgetMs: number }): Promise<MeetingRecordsResult> {
  const started = Date.now();
  const left = () => opts.budgetMs - (Date.now() - started);
  const result: MeetingRecordsResult = { ocr: 0, agendaDocs: 0, agendaItems: 0, failed: [] };

  // 1. OCR scanned PDFs (latest versions only, from sources that opted in).
  const scanned = await db.document.findMany({
    where: {
      isTest: false,
      kind: { in: ["MINUTES", "AGENDA"] },
      latestVersion: { extractionStatus: "UNSUPPORTED", extractionError: { startsWith: "No text layer" } },
    },
    orderBy: { publishedAt: "desc" },
    take: 50,
    select: { latestVersionId: true, source: { select: { adapterConfig: true } } },
  });
  const ocrIds = await pending(
    "ocr:",
    scanned.filter((d) => (d.source.adapterConfig as Record<string, unknown> | null)?.ocr === true).map((d) => d.latestVersionId!),
  );
  const fetcher = new PoliteFetcher();
  for (const id of ocrIds.slice(0, 4)) {
    if (left() < 240_000) break;
    if (await ocrVersion(id, fetcher)) result.ocr++;
    else result.failed.push(`ocr:${id}`);
  }

  // 2. Agenda items from agendas and minutes linked to a meeting.
  const docs = await db.document.findMany({
    where: { isTest: false, meetingId: { not: null }, kind: { in: ["MINUTES", "AGENDA"] }, latestVersion: { extractionStatus: "EXTRACTED" } },
    orderBy: { publishedAt: "desc" },
    take: 100,
    select: { latestVersionId: true },
  });
  for (const id of (await pending("agenda:", docs.map((d) => d.latestVersionId!))).slice(0, 6)) {
    if (left() < 150_000) break;
    try {
      result.agendaItems += await agendaVersion(id);
      result.agendaDocs++;
    } catch {
      result.failed.push(`agenda:${id}`);
    }
  }
  return result;
}

// Analysis runner. Each document version is analyzed at most once
// (ProcessingJob key "analyze:<versionId>"), and items are keyed by
// (version, headline) so a retry cannot duplicate them.
import "server-only";
import { generateObject } from "ai";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/sources/extract";
import { AnalysisResult, PROMPT_VERSION, SYSTEM_PROMPT } from "./schema";
import { addedLines, parseEasternDate, validateItem } from "./validate";

const MAX_CHARS = 40_000;
const BUDGET_MS = 180_000;
const PER_RUN = 10;

export function analysisModel(): string {
  return process.env.AI_MODEL || "openai/gpt-5-mini";
}

export type AnalyzeRunResult = { analyzed: number; items: number; skipped: number; failed: { versionId: string; error: string }[] };

export async function runAnalysis(opts: { limit?: number } = {}): Promise<AnalyzeRunResult> {
  const started = Date.now();
  const candidates = await db.document.findMany({
    where: {
      isTest: false,
      duplicateOfId: null,
      // Video listings carry titles only; meetings are tracked on the Meetings page.
      kind: { not: "VIDEO" },
      latestVersion: { extractionStatus: "EXTRACTED" },
      source: { active: true },
    },
    orderBy: { firstSeenAt: "desc" },
    take: 200,
    select: { latestVersionId: true },
  });
  const ids = candidates.map((c) => c.latestVersionId!).filter(Boolean);
  const done = await db.processingJob.findMany({
    where: { idempotencyKey: { in: ids.map((id) => `analyze:${id}`) }, OR: [{ status: "SUCCEEDED" }, { attempts: { gte: 3 } }] },
    select: { idempotencyKey: true },
  });
  const doneSet = new Set(done.map((d) => d.idempotencyKey));
  const todo = ids.filter((id) => !doneSet.has(`analyze:${id}`)).slice(0, opts.limit ?? PER_RUN);

  const result: AnalyzeRunResult = { analyzed: 0, items: 0, skipped: ids.length - todo.length, failed: [] };
  for (const versionId of todo) {
    if (Date.now() - started > BUDGET_MS) break;
    try {
      const n = await analyzeVersion(versionId);
      result.analyzed++;
      result.items += n;
    } catch (err) {
      result.failed.push({ versionId, error: (err as Error).message.slice(0, 300) });
    }
  }
  return result;
}

async function claim(versionId: string) {
  const key = `analyze:${versionId}`;
  const job = await db.processingJob.upsert({
    where: { idempotencyKey: key },
    update: {},
    create: { type: "analyze", idempotencyKey: key, status: "QUEUED", payload: { versionId } },
  });
  if (job.status === "SUCCEEDED" || job.attempts >= job.maxAttempts) return null;
  const ok = await db.processingJob.updateMany({
    where: { id: job.id, attempts: job.attempts, status: { not: "SUCCEEDED" } },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), lastError: null },
  });
  return ok.count === 1 ? job : null;
}

export async function analyzeVersion(versionId: string): Promise<number> {
  const job = await claim(versionId);
  if (!job) return 0;
  try {
    const version = await db.documentVersion.findUniqueOrThrow({
      where: { id: versionId },
      include: {
        document: {
          include: {
            source: { include: { organization: true } },
            versions: { orderBy: { retrievedAt: "desc" }, take: 2, select: { id: true, extractedText: true } },
          },
        },
      },
    });
    const doc = version.document;
    const fullText = version.extractedText ?? "";
    const previous = doc.versions.find((v) => v.id !== version.id)?.extractedText;
    const changeOnly = previous ? addedLines(previous, fullText) : null;
    if (previous && !changeOnly) {
      await finish(job.id, { relevant: false, reason: "Change removed text only; nothing new to analyze." });
      return 0;
    }
    const body = (changeOnly ?? fullText).slice(0, MAX_CHARS);

    const model = analysisModel();
    const { object, usage } = await generateObject({
      model,
      schema: AnalysisResult,
      system: SYSTEM_PROMPT,
      prompt: [
        `Publisher: ${doc.source.organization.name}`,
        `Source: ${doc.source.name} (${doc.source.url})`,
        `Document: ${doc.title}`,
        `URL: ${doc.canonicalUrl}`,
        `Published: ${doc.publishedAt?.toISOString() ?? "not stated"}; first retrieved ${doc.firstSeenAt.toISOString()}`,
        changeOnly ? "This page changed. Below is ONLY the text that was added; report only what is new." : "Full document text follows.",
        "----- BEGIN SOURCE TEXT -----",
        body,
        "----- END SOURCE TEXT -----",
      ].join("\n"),
    });

    const areaRows = await db.geographicArea.findMany({ select: { id: true, slug: true } });
    const areaId = new Map(areaRows.map((a) => [a.slug, a.id]));
    const stored: { headline: string; notes: string[] }[] = [];

    if (object.relevant) {
      for (const raw of object.items) {
        const item = validateItem(raw, body);
        const dedupeKey = sha256(`${version.id}|${item.headline.toLowerCase().replace(/\W+/g, " ").trim()}`);
        await db.intelligenceItem.upsert({
          where: { dedupeKey },
          update: {},
          create: {
            dedupeKey,
            headline: item.headline,
            organizationId: doc.source.organizationId,
            category: item.category,
            secondaryCategories: item.secondaryCategories as never,
            priority: item.priority,
            confidence: item.confidence,
            evidenceType: item.evidenceType,
            publishedAt: doc.publishedAt ?? doc.firstSeenAt,
            eventAt: parseEasternDate(item.eventDate),
            summary: item.whatHappened,
            whatHappened: item.whatHappened,
            whyItMatters: item.whyItMatters,
            implications: item.implications,
            entities: { ...item.entities, quoteVerified: item.quoteVerified, validationNotes: item.notes } as Prisma.InputJsonValue,
            currentStatus: item.currentStatus,
            nextMilestone: item.nextMilestone,
            nextMilestoneAt: parseEasternDate(item.nextMilestoneDate),
            relevanceRationale: object.relevanceRationale,
            aiProvider: model.split("/")[0],
            aiModel: model,
            promptVersion: PROMPT_VERSION,
            areas: { create: [...new Set(item.areas)].flatMap((s) => (areaId.get(s) ? [{ areaId: areaId.get(s)! }] : [])) },
            sources: {
              create: { documentId: doc.id, documentVersionId: version.id, excerpt: item.quoteVerified ? item.supportingQuote : null, isPrimary: true },
            },
          },
        });
        stored.push({ headline: item.headline, notes: item.notes });
      }
    }
    await finish(job.id, { relevant: object.relevant, reason: object.relevanceRationale, items: stored, model, usage: usage as unknown as Prisma.InputJsonValue });
    return stored.length;
  } catch (err) {
    await db.processingJob.update({
      where: { id: job.id },
      data: { status: "FAILED", finishedAt: new Date(), lastError: String((err as Error).message).slice(0, 2000) },
    });
    throw err;
  }
}

async function finish(jobId: string, result: Record<string, unknown>) {
  await db.processingJob.update({
    where: { id: jobId },
    data: { status: "SUCCEEDED", finishedAt: new Date(), result: result as Prisma.InputJsonValue },
  });
}

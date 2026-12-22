// Monitoring runner. Safe to retry: jobs are keyed by 15-minute slot, documents
// by (source, canonical URL), versions by (document, content hash), and blobs
// by content hash. A source counts as monitored only after a recorded success.
import "server-only";
import { put } from "@vercel/blob";
import type { CheckOutcome, Prisma, Source } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ADAPTERS } from "./adapters";
import type { DiscoveredItem } from "./adapters/types";
import { docxToText, EXTRACTOR_VERSION, htmlToText, isDocxBytes, isPdf, isPdfBytes, pdfToText, sha256, type Extraction } from "./extract";
import { PoliteFetcher, SourceAccessError } from "./fetcher";
import { parseEasternDate } from "@/lib/analysis/validate";
import { isDue, monitorSlot, nextMonitoringState } from "./status";

const SOURCE_BUDGET_MS = 200_000; // stop starting sources after this
const ITEM_BUDGET_MS = 250_000; // stop fetching documents after this (maxDuration is 300s)
const DEFAULT_MAX_NEW = 12;

export type SourceRunResult = {
  slug: string;
  outcome: CheckOutcome;
  itemsFound: number;
  newDocuments: number;
  changedDocuments: number;
  deferred: number;
  error?: string;
};

export type MonitorRunResult =
  | { status: "skipped"; reason: string; jobKey: string }
  | { status: "completed"; jobKey: string; sources: SourceRunResult[] };

type Options = { now?: Date; only?: string[]; force?: boolean; isTest?: boolean };

export async function runMonitor(opts: Options = {}): Promise<MonitorRunResult> {
  const now = opts.now ?? new Date();
  const manual = Boolean(opts.force || opts.only?.length);
  const jobKey = manual ? `monitor:manual:${now.toISOString()}` : `monitor:${monitorSlot(now)}`;

  const job = await claimJob(jobKey, now);
  if (!job) return { status: "skipped", reason: "this time slot already ran or is running", jobKey };

  const started = Date.now();
  const results: SourceRunResult[] = [];
  try {
    const sources = await db.source.findMany({
      where: { active: true, adapterKey: { not: null }, ...(opts.only?.length ? { slug: { in: opts.only } } : {}) },
      orderBy: [{ lastCheckedAt: { sort: "asc", nulls: "first" } }],
    });
    const fetcher = new PoliteFetcher();
    for (const source of sources) {
      if (!opts.force && !isDue(source, now)) continue;
      if (Date.now() - started > SOURCE_BUDGET_MS) break;
      results.push(await checkSource(source, fetcher, job.id, started, Boolean(opts.isTest)));
    }
    await db.processingJob.update({
      where: { id: job.id },
      data: { status: "SUCCEEDED", finishedAt: new Date(), result: { sources: results } as unknown as Prisma.InputJsonValue },
    });
    return { status: "completed", jobKey, sources: results };
  } catch (err) {
    await db.processingJob.update({
      where: { id: job.id },
      data: { status: "FAILED", finishedAt: new Date(), lastError: String((err as Error).stack ?? err).slice(0, 4000) },
    });
    throw err;
  }
}

async function claimJob(key: string, now: Date) {
  const existing = await db.processingJob.findUnique({ where: { idempotencyKey: key } });
  if (!existing) {
    try {
      return await db.processingJob.create({
        data: { type: "monitor", idempotencyKey: key, status: "RUNNING", attempts: 1, startedAt: now, scheduledFor: now },
      });
    } catch {
      return null; // a concurrent invocation created it first
    }
  }
  const stale = existing.status === "RUNNING" && existing.startedAt && now.getTime() - existing.startedAt.getTime() > 10 * 60_000;
  if (existing.status === "SUCCEEDED" || (existing.status === "RUNNING" && !stale)) return null;
  if (existing.attempts >= existing.maxAttempts) return null;
  // Retry: sources already checked in the failed attempt are no longer due.
  const claimed = await db.processingJob.updateMany({
    where: { id: existing.id, status: existing.status, attempts: existing.attempts },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: now, lastError: null },
  });
  return claimed.count === 1 ? existing : null;
}

async function checkSource(
  source: Source,
  fetcher: PoliteFetcher,
  jobId: string,
  runStarted: number,
  isTest: boolean,
): Promise<SourceRunResult> {
  const check = await db.sourceCheck.create({ data: { sourceId: source.id, jobId, isTest } });
  const config = (source.adapterConfig ?? {}) as Record<string, unknown>;
  const result: SourceRunResult = { slug: source.slug, outcome: "FAILED", itemsFound: 0, newDocuments: 0, changedDocuments: 0, deferred: 0 };
  let httpStatus: number | undefined;
  let listingHash: string | undefined;
  let note: string | undefined;

  try {
    const adapter = ADAPTERS[source.adapterKey!];
    if (!adapter) throw new SourceAccessError("FAILED", `Unknown adapter "${source.adapterKey}"`);
    const discovery = await adapter.discover({ fetcher, sourceUrl: source.url, config });
    httpStatus = discovery.httpStatus;
    note = discovery.note;
    result.itemsFound = discovery.items.length;
    listingHash = sha256(discovery.items.map((i) => i.url).sort().join("\n"));

    const maxNew = typeof config.maxNewPerRun === "number" ? config.maxNewPerRun : DEFAULT_MAX_NEW;
    let fetchedNew = 0;
    const itemErrors: string[] = [];
    const oversize: string[] = [];
    for (const item of discovery.items) {
      const existing = await db.document.findUnique({
        where: { sourceId_canonicalUrl: { sourceId: source.id, canonicalUrl: item.url } },
        include: { latestVersion: { select: { contentHash: true } } },
      });
      // Linked files are fetched once; their URLs are versioned by the publisher.
      if (existing && !item.inline && existing.latestVersionId) {
        await db.document.update({ where: { id: existing.id }, data: { lastSeenAt: new Date() } });
        continue;
      }
      if (!item.inline && (fetchedNew >= maxNew || Date.now() - runStarted > ITEM_BUDGET_MS)) {
        result.deferred++;
        continue;
      }
      if (!item.inline) fetchedNew++;
      try {
        const change = await storeItem(source, item, existing, fetcher, config, isTest);
        if (change === "new") result.newDocuments++;
        if (change === "changed") result.changedDocuments++;
      } catch (err) {
        // One unreadable linked file must not stop the rest of the listing, but it
        // is reported on the check, and a run that stored nothing counts as FAILED.
        if (item.inline || !(err instanceof SourceAccessError) || err.outcome !== "FAILED") throw err;
        // A file over the size limit will be over it on every run: noted on the
        // check, but not a source failure (the rest of the listing is healthy).
        if (err.message.startsWith("Response too large")) {
          oversize.push(`${item.title}: ${err.message}`);
          fetchedNew--; // refused by its declared size, so it does not use up this run's quota
        }
        else itemErrors.push(`${item.title}: ${err.message}`);
      }
    }
    if (oversize.length) {
      note = [`${oversize.length} file(s) over the 40 MB download limit, not stored: ${oversize.slice(0, 3).join("; ")}`, note].filter(Boolean).join(" | ");
    }
    if (itemErrors.length) {
      note = [`${itemErrors.length} file(s) not stored: ${itemErrors.slice(0, 3).join("; ")}`, note].filter(Boolean).join(" | ");
    }
    if (itemErrors.length && !result.newDocuments && !result.changedDocuments) throw new SourceAccessError("FAILED", note!);
    result.outcome = result.newDocuments || result.changedDocuments ? "SUCCESS_CHANGED" : "SUCCESS_NO_CHANGE";
  } catch (err) {
    if (err instanceof SourceAccessError) {
      result.outcome = err.outcome;
      httpStatus = err.httpStatus ?? httpStatus;
    }
    result.error = (err as Error).message.slice(0, 1000);
  }

  const finished = new Date();
  const state = nextMonitoringState(result.outcome, source);
  const success = result.outcome.startsWith("SUCCESS");
  await db.$transaction([
    db.sourceCheck.update({
      where: { id: check.id },
      data: {
        finishedAt: finished,
        outcome: result.outcome,
        httpStatus,
        contentHash: listingHash,
        itemsFound: result.itemsFound,
        newDocuments: result.newDocuments,
        changedDocuments: result.changedDocuments,
        errorMessage: result.error ?? (result.deferred ? `${result.deferred} new documents deferred to the next run (per-run limit)` : note ?? null),
      },
    }),
    db.source.update({
      where: { id: source.id },
      data: {
        lastCheckedAt: finished,
        ...(success ? { lastSuccessAt: finished } : {}),
        ...(result.outcome === "SUCCESS_CHANGED" ? { lastChangeAt: finished } : {}),
        // Deferred backlog: make the source due again on the next cron tick.
        ...(result.deferred ? { lastCheckedAt: new Date(finished.getTime() - source.checkIntervalMinutes * 60_000) } : {}),
        monitoringStatus: state.status,
        consecutiveFailures: state.consecutiveFailures,
      },
    }),
  ]);
  return result;
}

type ExistingDoc = { id: string; latestVersionId: string | null; latestVersion: { contentHash: string } | null } | null;

async function storeItem(
  source: Source,
  item: DiscoveredItem,
  existing: ExistingDoc,
  fetcher: PoliteFetcher,
  config: Record<string, unknown>,
  isTest: boolean,
): Promise<"new" | "changed" | "unchanged"> {
  let bytes: Uint8Array;
  let mimeType: string;
  let extraction: Extraction;
  let contentHash: string;

  if (item.inline) {
    mimeType = item.inline.mimeType;
    bytes = new TextEncoder().encode(item.inline.body);
    const text = htmlToText(item.inline.body, typeof config.contentSelector === "string" ? config.contentSelector : undefined);
    extraction = text ? { status: "EXTRACTED", text, error: null } : { status: "FAILED", text: null, error: "No readable text" };
    contentHash = sha256(text); // hash readable text, not volatile markup
  } else {
    const res = await fetcher.get(item.url, "*/*", { timeoutMs: typeof config.fetchTimeoutMs === "number" ? config.fetchTimeoutMs : undefined });
    bytes = res.bytes;
    mimeType = res.contentType || "application/octet-stream";
    contentHash = sha256(bytes);
    if (isPdf(mimeType, item.url) || isPdfBytes(bytes)) {
      mimeType = "application/pdf";
      extraction = await pdfToText(bytes);
    } else if (isDocxBytes(bytes)) {
      mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      extraction = docxToText(bytes);
    } else if (mimeType.includes("html")) {
      const text = htmlToText(res.text());
      extraction = text ? { status: "EXTRACTED", text, error: null } : { status: "FAILED", text: null, error: "No readable text" };
    } else extraction = { status: "UNSUPPORTED", text: null, error: `No extractor for ${mimeType}` };
  }

  if (existing?.latestVersion?.contentHash === contentHash) {
    await db.document.update({ where: { id: existing.id }, data: { lastSeenAt: new Date() } });
    return "unchanged";
  }

  const blobUrl = await storeOriginal(source.slug, contentHash, bytes, mimeType);
  const doc =
    existing ??
    (await db.document.upsert({
      where: { sourceId_canonicalUrl: { sourceId: source.id, canonicalUrl: item.url } },
      update: {},
      create: {
        sourceId: source.id,
        canonicalUrl: item.url,
        title: item.title.slice(0, 500),
        kind: item.kind,
        publishedAt: item.publishedAt,
        isTest,
      },
    }));

  const version = await db.documentVersion.upsert({
    where: { documentId_contentHash: { documentId: doc.id, contentHash } },
    update: {},
    create: {
      documentId: doc.id,
      contentHash,
      mimeType,
      byteSize: bytes.byteLength,
      blobUrl,
      extractionStatus: extraction.status,
      extractedText: extraction.text,
      extractionError: extraction.error,
      extractorVersion: EXTRACTOR_VERSION,
    },
  });

  // Cross-source duplicate: same content already stored under another document.
  const twin = existing
    ? null
    : await db.documentVersion.findFirst({
        where: { contentHash, documentId: { not: doc.id }, document: { duplicateOfId: null } },
        orderBy: { retrievedAt: "asc" },
        select: { documentId: true },
      });

  await db.document.update({
    where: { id: doc.id },
    data: {
      latestVersionId: version.id,
      lastSeenAt: new Date(),
      title: item.title.slice(0, 500),
      ...(twin ? { duplicateOfId: twin.documentId } : {}),
    },
  });
  const meetingId = item.meeting ? await linkMeeting(source, doc.id, item, isTest) : null;
  if (meetingId && item.captions) {
    // The government's own caption file is the transcript; it is written once and never edited.
    await db.transcript.upsert({
      where: { meetingId_recordingUrl_model: { meetingId, recordingUrl: item.url, model: "caption-file" } },
      update: {},
      create: {
        meetingId, recordingUrl: item.url, model: "caption-file", provider: "official caption file", origin: "caption-file", status: "COMPLETE",
        segments: item.captions.segments, durationSec: Math.round(item.captions.segments.at(-1)?.end ?? 0) || null,
      },
    });
  }
  else if (item.notAMeeting) await db.document.update({ where: { id: doc.id }, data: { meetingId: null } });
  return existing ? "changed" : "new";
}

async function storeOriginal(slug: string, hash: string, bytes: Uint8Array, mimeType: string): Promise<string | null> {
  // Vercel OIDC + BLOB_STORE_ID in deployments; a read-write token only for local runs.
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) return null;
  const ext = mimeType === "application/pdf" ? "pdf" : mimeType.includes("wordprocessingml") ? "docx" : mimeType.includes("html") ? "html" : mimeType.includes("xml") ? "xml" : "bin";
  const blob = await put(`sources/${slug}/${hash}.${ext}`, Buffer.from(bytes), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: mimeType,
  });
  return blob.url;
}

/**
 * Upsert the meeting a document records (one per organization, body and Eastern
 * date) and link the document to it. The time of day is not published in these
 * feeds, so startsAt is noon Eastern on the meeting date and pages show the date only.
 */
async function linkMeeting(source: Source, documentId: string, item: DiscoveredItem, isTest: boolean) {
  const ref = item.meeting!;
  const startsAt = parseEasternDate(ref.date);
  if (!startsAt) return null;
  const held = startsAt.getTime() <= Date.now() + 12 * 3_600_000;
  const meeting = await db.meeting.upsert({
    where: { organizationId_body_startsAt: { organizationId: source.organizationId, body: ref.body, startsAt } },
    update: { title: ref.title.slice(0, 300), ...(ref.videoUrl ? { videoUrl: ref.videoUrl } : {}), ...(held ? { status: "HELD" as const } : {}) },
    create: {
      organizationId: source.organizationId,
      body: ref.body,
      title: ref.title.slice(0, 300),
      startsAt,
      status: held ? "HELD" : "SCHEDULED",
      videoUrl: ref.videoUrl,
      isTest,
    },
  });
  await db.document.update({ where: { id: documentId }, data: { meetingId: meeting.id } });
  return meeting.id;
}

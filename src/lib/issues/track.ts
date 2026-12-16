// Links analyzed items to tracked issues. The model proposes; code decides:
// status changes need a verbatim quote from the source, low-confidence
// matches stay SUGGESTED for the owner to confirm, and each item is tracked
// once (ProcessingJob "track:<itemId>").
import "server-only";
import { generateObject } from "ai";
import { z } from "zod";
import type { IssueStatus, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { analysisModel } from "@/lib/analysis/analyze";
import { parseEasternDate, quoteIsInSource } from "@/lib/analysis/validate";
import { candidateScore, FINAL_STATUSES, formatReference, isTrackable, referencePrefix } from "./match";

export const TRACK_PROMPT_VERSION = "p4-1";
const STATUSES = ["PROPOSED", "UNDER_REVIEW", "HEARING_SCHEDULED", "PENDING_DECISION", "APPROVED", "APPROVED_WITH_CONDITIONS", "REJECTED", "DEFERRED", "WITHDRAWN", "IN_PROGRESS", "COMPLETED", "CLOSED", "UNKNOWN"] as const;

const Decision = z.object({
  action: z.enum(["link", "create", "none"]).describe("link: same matter as one candidate issue. create: a new matter worth tracking. none: not an ongoing matter."),
  issueReference: z.string().nullable().describe("Reference of the candidate to link, when action is link."),
  matchConfidence: z.enum(["HIGH", "MEDIUM", "LOW"]),
  matchRationale: z.string(),
  newIssue: z
    .object({
      title: z.string().max(140),
      description: z.string(),
      locationText: z.string().nullable(),
      parcelOrCaseIds: z.array(z.string()),
    })
    .nullable(),
  status: z.enum(STATUSES).nullable().describe("The matter's status as of this document, only if the document states it."),
  statusQuote: z.string().nullable().describe("Verbatim passage from the source text that shows the status."),
  statusDate: z.string().nullable().describe("YYYY-MM-DD the status took effect, if stated."),
  eventDescription: z.string().describe("One factual sentence for the issue timeline."),
});

const SYSTEM = `You maintain a tracker of ongoing local-government matters (rezonings, annexations, developments, road and utility projects, budgets) for Harrisburg and Cabarrus County, NC.
Given one new analyzed item with its source text and a list of candidate open issues, decide whether it belongs to a candidate, starts a new tracked matter, or is not an ongoing matter.
Never invent statuses, votes or decisions. Set "status" only when the source text states it, and copy "statusQuote" character-for-character from the source text.
A scheduled hearing is HEARING_SCHEDULED; an application or request is PROPOSED; staff review is UNDER_REVIEW; a vote that approved it is APPROVED.`;

export async function runTracking(opts: { limit?: number; budgetMs?: number } = {}) {
  const started = Date.now();
  const items = await db.intelligenceItem.findMany({
    where: { isTest: false, createdAt: { gte: new Date(Date.now() - 30 * 86400_000) } },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: { id: true, category: true, priority: true, evidenceType: true },
  });
  const trackable = items.filter(isTrackable);
  const done = new Set(
    (await db.processingJob.findMany({
      where: { idempotencyKey: { in: trackable.map((i) => `track:${i.id}`) }, OR: [{ status: "SUCCEEDED" }, { attempts: { gte: 3 } }] },
      select: { idempotencyKey: true },
    })).map((j) => j.idempotencyKey),
  );
  const todo = trackable.filter((i) => !done.has(`track:${i.id}`)).slice(0, opts.limit ?? 10);
  const out = { tracked: 0, failed: [] as string[] };
  for (const item of todo) {
    if (Date.now() - started > (opts.budgetMs ?? 60_000)) break;
    try {
      await trackItem(item.id);
      out.tracked++;
    } catch (err) {
      out.failed.push(`${item.id}: ${(err as Error).message.slice(0, 200)}`);
    }
  }
  return out;
}

async function claim(itemId: string) {
  const key = `track:${itemId}`;
  const job = await db.processingJob.upsert({ where: { idempotencyKey: key }, update: {}, create: { type: "track", idempotencyKey: key, payload: { itemId } } });
  if (job.status === "SUCCEEDED" || job.attempts >= job.maxAttempts) return null;
  const ok = await db.processingJob.updateMany({
    where: { id: job.id, attempts: job.attempts, status: { not: "SUCCEEDED" } },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), lastError: null },
  });
  return ok.count ? job : null;
}

export async function trackItem(itemId: string) {
  const job = await claim(itemId);
  if (!job) return;
  try {
    const item = await db.intelligenceItem.findUniqueOrThrow({
      where: { id: itemId },
      include: {
        areas: { include: { area: true } },
        sources: { where: { isPrimary: true }, include: { document: { include: { latestVersion: { select: { extractedText: true } } } } } },
      },
    });
    const source = item.sources[0];
    const sourceText = source?.document.latestVersion?.extractedText ?? "";
    const itemText = `${item.headline}\n${item.whatHappened}\n${JSON.stringify(item.entities ?? {})}`;

    const open = await db.issue.findMany({ where: { isTest: false, finalDisposition: null }, select: { id: true, reference: true, title: true, description: true, status: true, parcelIds: true, locationText: true } });
    const candidates = open
      .map((i) => ({ i, score: candidateScore(itemText, `${i.title}\n${i.description}\n${i.parcelIds.join(" ")}\n${i.locationText ?? ""}`) }))
      .filter((c) => c.score > 0.08)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    const model = analysisModel();
    const { object: d } = await generateObject({
      model,
      schema: Decision,
      system: SYSTEM,
      prompt: [
        `NEW ITEM: ${item.headline}`,
        `Category: ${item.category}; evidence: ${item.evidenceType}; areas: ${item.areas.map((a) => a.area.name).join(", ")}`,
        `What happened: ${item.whatHappened}`,
        `Source document: ${source?.document.title ?? "unknown"}`,
        "----- SOURCE TEXT -----",
        sourceText.slice(0, 20_000),
        "----- CANDIDATE OPEN ISSUES -----",
        candidates.length ? candidates.map(({ i }) => `${i.reference} | ${i.status} | ${i.title} | ${i.description.slice(0, 300)}`).join("\n") : "(none)",
      ].join("\n"),
    });

    const quoteOk = Boolean(d.status && d.statusQuote && quoteIsInSource(d.statusQuote, sourceText));
    const status: IssueStatus | null = quoteOk ? d.status : null;
    const occurredAt = parseEasternDate(d.statusDate) ?? item.publishedAt ?? item.createdAt;
    let issueId: string | null = null;
    let outcome = "none";

    if (d.action === "link" && d.issueReference) {
      const target = candidates.find((c) => c.i.reference === d.issueReference)?.i;
      if (target) {
        issueId = target.id;
        outcome = "linked";
      }
    } else if (d.action === "create" && d.newIssue) {
      issueId = await createIssue(item, d.newIssue, status ?? "PROPOSED", occurredAt);
      outcome = "created";
    }

    if (issueId) {
      const confirmed = d.matchConfidence !== "LOW" || outcome === "created";
      await db.issueDocument.create({
        data: {
          issueId,
          intelligenceItemId: item.id,
          documentId: source?.documentId,
          matchStatus: confirmed ? "CONFIRMED" : "SUGGESTED",
          matchConfidence: d.matchConfidence,
          matchRationale: d.matchRationale,
        },
      });
      if (confirmed) await recordEvent(issueId, { status, occurredAt, d, quoteOk, item, source, model });
    }

    await db.processingJob.update({
      where: { id: job.id },
      data: {
        status: "SUCCEEDED",
        finishedAt: new Date(),
        result: { outcome, issueId, action: d.action, status, quoteVerified: quoteOk, rationale: d.matchRationale } as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    await db.processingJob.update({ where: { id: job.id }, data: { status: "FAILED", finishedAt: new Date(), lastError: (err as Error).message.slice(0, 2000) } });
    throw err;
  }
}

type ItemForIssue = { category: Prisma.IssueCreateInput["category"]; organizationId: string | null; areas: { area: { id: string; slug: string } }[]; publishedAt: Date | null; createdAt: Date };

async function createIssue(
  item: ItemForIssue,
  n: { title: string; description: string; locationText: string | null; parcelOrCaseIds: string[] },
  status: IssueStatus,
  at: Date,
): Promise<string> {
  const area = item.areas.find((a) => a.area.slug === "harrisburg") ?? item.areas[0];
  const prefix = referencePrefix(area?.area.slug);
  const year = at.getUTCFullYear();
  for (let attempt = 0; attempt < 5; attempt++) {
    const count = await db.issue.count({ where: { reference: { startsWith: `${prefix}-${year}-` } } });
    try {
      const issue = await db.issue.create({
        data: {
          reference: formatReference(prefix, year, count + 1 + attempt),
          title: n.title,
          description: n.description,
          category: item.category,
          areaId: area?.area.id,
          locationText: n.locationText,
          parcelIds: n.parcelOrCaseIds.slice(0, 20),
          status,
          firstDetectedAt: item.publishedAt ?? item.createdAt,
          lastUpdatedAt: at,
          ...(item.organizationId ? { organizations: { create: { organizationId: item.organizationId, role: "publisher" } } } : {}),
        },
      });
      return issue.id;
    } catch (err) {
      if (!String(err).includes("Unique constraint")) throw err;
    }
  }
  throw new Error("Could not allocate an issue reference");
}

async function recordEvent(
  issueId: string,
  e: {
    status: IssueStatus | null;
    occurredAt: Date;
    d: z.infer<typeof Decision>;
    quoteOk: boolean;
    item: { id: string; nextMilestone: string | null; nextMilestoneAt: Date | null; confidence: Prisma.IssueEventCreateInput["confidence"] };
    source: { documentId: string; document: { canonicalUrl: string } } | undefined;
    model: string;
  },
) {
  const issue = await db.issue.findUniqueOrThrow({ where: { id: issueId } });
  const changes = e.status && e.status !== issue.status && !issue.finalDisposition;
  await db.$transaction([
    db.issueEvent.create({
      data: {
        issueId,
        occurredAt: e.occurredAt,
        fromStatus: changes ? issue.status : null,
        toStatus: changes ? e.status : null,
        description: e.d.eventDescription,
        evidenceDocumentId: e.source?.documentId,
        evidenceExcerpt: e.quoteOk ? e.d.statusQuote : null,
        evidenceUrl: e.source?.document.canonicalUrl,
        confidence: e.quoteOk ? e.item.confidence : "LOW",
        aiModel: e.model,
        promptVersion: TRACK_PROMPT_VERSION,
      },
    }),
    db.issue.update({
      where: { id: issueId },
      data: {
        lastUpdatedAt: e.occurredAt > issue.lastUpdatedAt ? e.occurredAt : issue.lastUpdatedAt,
        ...(changes ? { status: e.status!, ...(FINAL_STATUSES.includes(e.status!) ? { finalDisposition: e.status! } : {}) } : {}),
        ...(e.item.nextMilestone ? { nextMilestone: e.item.nextMilestone, nextMilestoneAt: e.item.nextMilestoneAt } : {}),
      },
    }),
  ]);
}

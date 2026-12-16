"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { IssueStatus } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { FINAL_STATUSES } from "@/lib/issues/match";

const STATUSES = ["PROPOSED", "UNDER_REVIEW", "HEARING_SCHEDULED", "PENDING_DECISION", "APPROVED", "APPROVED_WITH_CONDITIONS", "REJECTED", "DEFERRED", "WITHDRAWN", "IN_PROGRESS", "COMPLETED", "CLOSED", "UNKNOWN"] as const;

export async function reviewMatch(formData: FormData) {
  const session = await requireUser();
  const { linkId, decision } = z.object({ linkId: z.string(), decision: z.enum(["CONFIRMED", "REJECTED"]) }).parse(Object.fromEntries(formData));
  const link = await db.issueDocument.update({
    where: { id: linkId },
    data: { matchStatus: decision, reviewedAt: new Date() },
    include: { issue: true, intelligenceItem: true },
  });
  if (decision === "CONFIRMED" && link.intelligenceItem) {
    await db.issueEvent.create({
      data: {
        issueId: link.issueId,
        occurredAt: link.intelligenceItem.publishedAt ?? link.intelligenceItem.createdAt,
        description: `Linked by owner: ${link.intelligenceItem.headline}`,
        evidenceDocumentId: link.documentId,
        confidence: link.matchConfidence,
      },
    });
  }
  await audit({ actor: session.email, userId: session.sub, action: `issue.match.${decision.toLowerCase()}`, entityType: "IssueDocument", entityId: linkId });
  revalidatePath(`/issues/${link.issue.reference}`);
}

export async function setStatus(formData: FormData) {
  const session = await requireUser();
  const input = z
    .object({ issueId: z.string(), status: z.enum(STATUSES), note: z.string().trim().min(3).max(1000), evidenceUrl: z.string().url().or(z.literal("")) })
    .parse(Object.fromEntries(formData));
  const issue = await db.issue.findUniqueOrThrow({ where: { id: input.issueId } });
  const status = input.status as IssueStatus;
  await db.$transaction([
    db.issueEvent.create({
      data: {
        issueId: issue.id,
        occurredAt: new Date(),
        fromStatus: issue.status,
        toStatus: status,
        description: `Owner update: ${input.note}`,
        evidenceUrl: input.evidenceUrl || null,
        confidence: "HIGH",
      },
    }),
    db.issue.update({
      where: { id: issue.id },
      data: { status, lastUpdatedAt: new Date(), finalDisposition: FINAL_STATUSES.includes(status) ? status : null },
    }),
  ]);
  await audit({ actor: session.email, userId: session.sub, action: "issue.status.set", entityType: "Issue", entityId: issue.id, details: { from: issue.status, to: status } });
  revalidatePath(`/issues/${issue.reference}`);
}

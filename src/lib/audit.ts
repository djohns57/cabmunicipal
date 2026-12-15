import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export async function audit(entry: {
  actor: string;
  action: string;
  userId?: string;
  entityType?: string;
  entityId?: string;
  details?: Prisma.InputJsonValue;
  ip?: string | null;
}) {
  await db.auditLog.create({ data: { ...entry, ip: entry.ip ?? undefined } });
}

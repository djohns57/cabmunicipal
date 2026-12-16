import "server-only";
import { db } from "@/lib/db";
import type { EmailConfig } from "./provider";

/**
 * Sends one email at most once per idempotency key. A key already SENT is a
 * no-op; a FAILED or QUEUED key is retried with the same provider key.
 */
export async function deliverOnce(
  cfg: EmailConfig,
  key: string,
  msg: { subject: string; html: string; text: string },
  link: { briefingId?: string; alertId?: string },
): Promise<"sent" | "already-sent"> {
  const owner = await db.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!owner) throw new Error("No owner user row yet (sign in once first)");
  const n = await db.notification.upsert({
    where: { idempotencyKey: key },
    update: {},
    create: { idempotencyKey: key, userId: owner.id, provider: cfg.provider.name, ...link },
  });
  if (n.status === "SENT") return "already-sent";
  try {
    const { id } = await cfg.provider.send({ ...msg, to: cfg.to, from: cfg.from, idempotencyKey: key });
    await db.notification.update({ where: { id: n.id }, data: { status: "SENT", sentAt: new Date(), providerMessageId: id, attempts: { increment: 1 }, lastError: null } });
    return "sent";
  } catch (err) {
    await db.notification.update({ where: { id: n.id }, data: { status: "FAILED", attempts: { increment: 1 }, lastError: (err as Error).message.slice(0, 1000) } });
    throw err;
  }
}

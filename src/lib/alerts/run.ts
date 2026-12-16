// Critical alerts: a CRITICAL item whose supporting quote was verified is
// validated and emailed once (Alert.dedupeKey "item:<id>", Notification
// "alert:<alertId>"). Same-headline repeats within 24 hours are suppressed.
import "server-only";
import { db } from "@/lib/db";
import { deliverOnce } from "@/lib/email/deliver";
import { emailConfig } from "@/lib/email/provider";
import { appUrl } from "@/lib/briefing/run";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function runAlerts(now = new Date()) {
  const items = await db.intelligenceItem.findMany({
    where: { isTest: false, priority: "CRITICAL", createdAt: { gte: new Date(now.getTime() - 48 * 3600_000) } },
    include: { sources: { where: { isPrimary: true }, include: { document: { select: { title: true, canonicalUrl: true } } } } },
  });
  const cfg = await emailConfig();
  const out = { validated: 0, sent: 0, suppressed: 0, failed: 0, emailConfigured: Boolean(cfg) };

  for (const item of items) {
    const verified = (item.entities as { quoteVerified?: boolean } | null)?.quoteVerified === true;
    const src = item.sources[0];
    const dup = await db.alert.findFirst({
      where: { intelligenceItemId: { not: item.id }, status: "SENT", intelligenceItem: { headline: item.headline }, detectedAt: { gte: new Date(now.getTime() - 24 * 3600_000) } },
    });
    const notes = [!verified && "supporting quote not verified", !src && "no source document", dup && "duplicate of an alert sent in the last 24 hours"].filter(Boolean).join("; ");
    const alert = await db.alert.upsert({
      where: { dedupeKey: `item:${item.id}` },
      update: {},
      create: {
        dedupeKey: `item:${item.id}`,
        intelligenceItemId: item.id,
        priority: item.priority,
        status: dup ? "SUPPRESSED_DUPLICATE" : notes ? "FAILED" : "VALIDATED",
        validatedAt: notes ? null : now,
        validationNotes: notes || null,
      },
    });
    if (alert.status === "SUPPRESSED_DUPLICATE") { out.suppressed++; continue; }
    if (alert.status !== "VALIDATED") continue;
    out.validated++;
    if (!cfg) continue;
    try {
      await deliverOnce(
        cfg,
        `alert:${alert.id}`,
        {
          subject: `CRITICAL: ${item.headline}`,
          text: `${item.whatHappened}\n\n"${src!.excerpt ?? ""}"\n\nAI analysis: ${item.whyItMatters}\n\nSource: ${src!.document.canonicalUrl}\nDashboard: ${appUrl()}/feed`,
          html: `<div style="font-family:Georgia,serif;max-width:640px"><p style="color:#b42318;font-weight:bold">CRITICAL ALERT</p><h2>${esc(item.headline)}</h2><p>${esc(item.whatHappened)}</p>${src!.excerpt ? `<p style="font-style:italic;border-left:3px solid #2f7d4a;padding-left:8px">“${esc(src!.excerpt)}”</p>` : ""}<p style="background:#f2eefb;padding:6px 8px"><b>AI analysis:</b> ${esc(item.whyItMatters)}</p><p>Source: <a href="${esc(src!.document.canonicalUrl)}">${esc(src!.document.title)}</a></p></div>`,
        },
        { alertId: alert.id },
      );
      await db.alert.update({ where: { id: alert.id }, data: { status: "SENT" } });
      out.sent++;
    } catch {
      out.failed++;
    }
  }
  return out;
}

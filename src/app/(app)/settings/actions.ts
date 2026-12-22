"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { composeBriefing, validateBriefing } from "@/lib/briefing/compose";
import { buildBriefingInput } from "@/lib/briefing/run";
import { deliverOnce } from "@/lib/email/deliver";
import { emailConfig } from "@/lib/email/provider";
import { easternDate } from "@/lib/time/eastern";

// Sends a clearly marked test copy of what tomorrow's briefing would contain
// (last 24 hours). It is not stored as a briefing and does not affect the 8 AM run.
export async function sendTestBriefing() {
  const session = await requireUser();
  if (!(await consumeRateLimit("test-briefing", 3, 600))) redirect("/settings?test=limited");
  const cfg = await emailConfig();
  if (!cfg) redirect("/settings?test=not-configured");
  const now = new Date();
  const input = await buildBriefingInput(easternDate(now), now, new Date(now.getTime() - 24 * 3600_000), now);
  const errors = validateBriefing(input);
  if (errors.length) redirect(`/settings?test=invalid`);
  const b = composeBriefing(input);
  const key = `test-briefing:${now.toISOString()}`;
  let outcome = "sent";
  try {
    await deliverOnce(cfg, key, { subject: `[TEST] ${b.subject}`, html: `<p style="color:#b42318"><b>Test send</b>, not the scheduled briefing.</p>${b.html}`, text: `TEST SEND, not the scheduled briefing.\n\n${b.text}` }, {});
  } catch {
    outcome = "failed";
  }
  await audit({ actor: session.email, userId: session.sub, action: `email.test_briefing.${outcome}`, details: { key } });
  redirect(`/settings?test=${outcome}`);
}

/** Saves the spelling list the transcriber is given (names, streets, projects). */
export async function saveGlossary(formData: FormData) {
  const session = await requireUser();
  const value = String(formData.get("glossary") ?? "").slice(0, 2000);
  const { db } = await import("@/lib/db");
  const { GLOSSARY_KEY } = await import("@/lib/transcripts/run");
  await db.appSetting.upsert({ where: { key: GLOSSARY_KEY }, update: { value }, create: { key: GLOSSARY_KEY, value } });
  await audit({ actor: session.email, userId: session.sub, action: "transcribe.glossary_saved", details: { chars: value.length } });
  redirect("/settings?glossary=saved");
}

/** Briefing: show all Concord items, or only those touching Harrisburg or the county. */
export async function saveConcordScope(formData: FormData) {
  const session = await requireUser();
  const value = formData.get("scope") === "relevant" ? "relevant" : "all";
  const { db } = await import("@/lib/db");
  const { CONCORD_SCOPE_KEY } = await import("@/lib/briefing/run-helpers");
  await db.appSetting.upsert({ where: { key: CONCORD_SCOPE_KEY }, update: { value }, create: { key: CONCORD_SCOPE_KEY, value } });
  await audit({ actor: session.email, userId: session.sub, action: "briefing.concord_scope_saved", details: { value } });
  redirect("/settings?concord=saved");
}

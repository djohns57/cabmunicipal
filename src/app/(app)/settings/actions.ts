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

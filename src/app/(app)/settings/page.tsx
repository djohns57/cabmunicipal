import { headers } from "next/headers";
import { PageHeader, Panel, StatusDot } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { SubmitButton } from "@/components/submit-button";
import { gmailCredential, googleClient, grantExpiry, noticesCredential, redirectUri } from "@/lib/google/oauth";
import { formatEastern } from "@/lib/time/eastern";
import { saveConcordScope, saveGlossary, sendTestBriefing } from "./actions";
import { CONCORD_SCOPE_KEY } from "@/lib/briefing/run-helpers";
import { GLOSSARY_KEY } from "@/lib/transcripts/run";
import { ytCaptionsConfigured, ytCaptionsDailyLimit } from "@/lib/transcripts/yt-captions";

export const metadata = { title: "Settings" };

// Reports whether each integration is configured — never the values.
function configStatus() {
  const has = (k: string) => Boolean(process.env[k]);
  return [
    { name: "Database (Neon)", ok: has("DATABASE_URL"), phase: 1 },
    { name: "Session signing key", ok: has("SESSION_SECRET"), phase: 1 },
    { name: "Admin sign-in", ok: has("ADMIN_EMAIL") && (has("ADMIN_PASSWORD_HASH") || has("ADMIN_PASSWORD")), phase: 1 },
    { name: "Cron authentication", ok: has("CRON_SECRET"), phase: 1 },
    { name: "Document storage (Vercel Blob)", ok: has("BLOB_STORE_ID") || has("BLOB_READ_WRITE_TOKEN"), phase: 2 },
    { name: "AI model via Vercel AI Gateway", ok: process.env.VERCEL === "1" || has("AI_GATEWAY_API_KEY"), phase: 3 },
    { name: "Google OAuth client (Gmail sending)", ok: has("GOOGLE_CLIENT_ID") && has("GOOGLE_CLIENT_SECRET"), phase: 5 },
  ];
}

const MESSAGES: Record<string, string> = {
  connected: "Gmail connected.",
  "notices-connected": "Notices inbox connected (read-only). New official emails are checked every 15 minutes.",
  "notices-same-account": "That is the account that sends your briefings. Connect the separate inbox you created for notices.",
  denied: "Gmail access was not granted.",
  "bad-state": "The sign-in link expired. Try Connect Gmail again.",
  error: "Connecting Gmail failed; see the audit log.",
  "not-configured": "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel first.",
  sent: "Test briefing sent. Check your inbox.",
  limited: "Test sends are limited to 3 every 10 minutes.",
  failed: "The test send failed; see Daily Briefings for the error.",
  invalid: "The test briefing failed validation, so it was not sent.",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string; test?: string }> }) {
  const session = await requireUser();
  const sp = await searchParams;
  const notice = MESSAGES[sp.gmail ?? sp.test ?? ""];
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const [client, gmail, inbox] = [googleClient(), await gmailCredential(), await noticesCredential()];
  const glossary = (await db.appSetting.findUnique({ where: { key: GLOSSARY_KEY } }))?.value ?? "";
  const concordScope = (await db.appSetting.findUnique({ where: { key: CONCORD_SCOPE_KEY } }))?.value === "relevant" ? "relevant" : "all";
  const ytDay = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const [ytUsed, ytLast, ytCount] = await Promise.all([
    db.processingJob.count({ where: { type: "ytcap", startedAt: { gte: ytDay } } }),
    db.processingJob.findFirst({ where: { type: "ytcap" }, orderBy: { startedAt: "desc" }, select: { status: true, startedAt: true, lastError: true } }),
    db.transcript.count({ where: { origin: "third-party-captions", status: "COMPLETE" } }),
  ]);
  const emailSources = await db.source.findMany({
    where: { retrievalMethod: "EMAIL_SUBSCRIPTION" },
    orderBy: { name: "asc" },
    select: { name: true, monitoringStatus: true, lastSuccessAt: true, _count: { select: { documents: true } }, checks: { orderBy: { startedAt: "desc" }, take: 1, select: { errorMessage: true } } },
  });
  const lastTest = await db.notification.findFirst({ where: { idempotencyKey: { startsWith: "test-briefing:" } }, orderBy: { createdAt: "desc" } });
  const user = await db.user.findUnique({ where: { id: session.sub } });
  const env = process.env.VERCEL_ENV ?? "local";

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Configuration" title="Settings" />
      {notice ? <p className="rounded bg-paper px-3 py-2 text-sm text-ink-950">{notice}</p> : null}
      <Panel title="Email delivery (Gmail)">
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2">
            <StatusDot tone={gmail ? (gmail.revokedAt ? "bad" : "good") : "idle"} />
            {gmail ? (
              gmail.revokedAt ? (
                <>Permission for <strong>{gmail.accountEmail}</strong> expired or was revoked {formatEastern(gmail.revokedAt)}. Click Reconnect Gmail.</>
              ) : (
                <>Sending from <strong>{gmail.accountEmail}</strong> (permission: send only)</>
              )
            ) : client ? "Not connected yet." : "Needs a Google OAuth client first."}
          </p>
          {gmail && !gmail.revokedAt ? (
            <p className="text-xs text-ink-700">
              Granted {formatEastern(gmail.grantedAt)}.{" "}
              {(() => {
                const expiry = grantExpiry(gmail);
                return expiry ? (
                  <>
                    This permission was granted while the Google app was in Testing status, so Google ends it around{" "}
                    <strong>{formatEastern(expiry)}</strong>. The app is now published: click Reconnect Gmail once and the new permission will not expire.
                  </>
                ) : (
                  <>The Google app is published, so this permission has no scheduled expiry. It ends only if you revoke it in your Google account.</>
                );
              })()}
            </p>
          ) : null}
          {lastTest ? (
            <p className="text-xs text-ink-400">
              Last test send: {formatEastern(lastTest.createdAt)}, {lastTest.status.toLowerCase()}
              {lastTest.lastError ? ` (${lastTest.lastError})` : ""}
            </p>
          ) : null}
          <p className="text-xs text-ink-400">
            Authorized redirect URI for the Google OAuth client: <code className="select-all rounded bg-paper px-1">{redirectUri(origin)}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            {client ? <a href="/api/auth/google/start" className="rounded bg-ink-950 px-3 py-1.5 text-white">{gmail ? "Reconnect Gmail" : "Connect Gmail"}</a> : null}
            {gmail && !gmail.revokedAt ? (
              <form action={sendTestBriefing}>
                <SubmitButton pendingText="Sending…" className="rounded border border-ink-950 px-3 py-1.5 text-ink-950">Send test briefing</SubmitButton>
              </form>
            ) : null}
          </div>
        </div>
      </Panel>
      <Panel title="Official email notices inbox">
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2">
            <StatusDot tone={inbox ? (inbox.revokedAt ? "bad" : "good") : "idle"} />
            {inbox ? (
              inbox.revokedAt ? (
                <>Permission for <strong>{inbox.accountEmail}</strong> expired or was revoked. Click Reconnect notices inbox.</>
              ) : (
                <>Reading official notices from <strong>{inbox.accountEmail}</strong> (permission: read only)</>
              )
            ) : (
              "Not connected yet."
            )}
          </p>
          <p className="text-xs text-ink-700">
            The town and county websites block this app, so it reads their official email subscriptions instead. Use a separate Google account created only for these
            subscriptions, never your personal inbox. Only messages that Gmail confirms really came from the town or county (or their mailing service, naming them) are stored.
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-ink-700">
            <li>Create a new Gmail account for notices.</li>
            <li>
              With that address, subscribe at{" "}
              <a className="underline" href="https://www.harrisburgnc.gov/list.aspx" target="_blank" rel="noreferrer">Harrisburg Notify Me</a> (Agenda Center, News Flash, Alert Center, Calendar) and{" "}
              <a className="underline" href="https://www.cabarruscounty.us/Connect-with-CabCo/Stay-Informed/CabCo-UPDATE-Newsletter" target="_blank" rel="noreferrer">CabCo UPDATE</a> and{" "}
              <a className="underline" href="https://www.cabarruscounty.us/Government/Departments/Communications-and-Outreach/CabCoALERT" target="_blank" rel="noreferrer">CabCoALERT</a> (email option).
            </li>
            <li>Confirm each subscription from that inbox, then click Connect notices inbox below and pick that account.</li>
          </ol>
          <ul className="space-y-1 text-xs">
            {emailSources.map((s) => (
              <li key={s.name}>
                {s.name}: {s.monitoringStatus.toLowerCase().replace(/_/g, " ")}, {s._count.documents} notice{s._count.documents === 1 ? "" : "s"} stored
                {s.lastSuccessAt ? `, last checked ${formatEastern(s.lastSuccessAt)}` : ""}
                {s.checks[0]?.errorMessage ? <span className="text-ink-400"> ({s.checks[0].errorMessage})</span> : null}
              </li>
            ))}
          </ul>
          {client ? (
            <a href="/api/auth/google/start?purpose=notices" className="inline-block rounded bg-ink-950 px-3 py-1.5 text-white">
              {inbox ? "Reconnect notices inbox" : "Connect notices inbox"}
            </a>
          ) : null}
        </div>
      </Panel>
      <Panel title="Other Cabarrus cities in the briefing">
        <form action={saveConcordScope} className="space-y-2 text-sm">
          <p className="text-xs text-ink-700">Concord, Kannapolis, Mount Pleasant and Midland items each appear in their own section after Harrisburg and county items (Concord capped at 15 a day, the other three at 15 together). All of them stay in the Intelligence Feed either way.</p>
          <label className="flex items-center gap-2"><input type="radio" name="scope" value="all" defaultChecked={concordScope === "all"} /> All developments from these cities</label>
          <label className="flex items-center gap-2"><input type="radio" name="scope" value="relevant" defaultChecked={concordScope === "relevant"} /> Only items that mention or affect Harrisburg or Cabarrus County</label>
          <SubmitButton pendingText="Saving…" className="rounded border border-ink-950 px-3 py-1.5 text-ink-950">Save</SubmitButton>
        </form>
      </Panel>
      <Panel title="YouTube captions (youtube-transcript.ai)">
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2">
            <StatusDot tone={ytCaptionsConfigured() ? (ytLast?.status === "FAILED" ? "bad" : "good") : "idle"} />
            {ytCaptionsConfigured()
              ? `Key set. ${ytUsed} of ${ytCaptionsDailyLimit()} requests used today (UTC). ${ytCount} meeting transcript${ytCount === 1 ? "" : "s"} fetched so far.`
              : "Not set up: add YT_TRANSCRIPT_API_KEY in the Vercel project's environment variables (Production), then redeploy."}
          </p>
          {ytLast ? <p className="text-xs text-ink-400">Last request {formatEastern(ytLast.startedAt!)}: {ytLast.status.toLowerCase()}{ytLast.lastError ? ` (${ytLast.lastError})` : ""}</p> : null}
          <p className="text-xs text-ink-700">
            For each new town or county meeting video on YouTube without a transcript, the app asks this third-party service for the video&apos;s captions (usually YouTube&apos;s automatic
            ones), every 20 minutes, newest meetings first, within the daily limit. They are labelled unofficial on the meeting page. The key stays in Vercel and is never shown here.
          </p>
        </div>
      </Panel>
      <Panel title="Transcription spelling list">
        <form action={saveGlossary} className="space-y-2 text-sm">
          <p className="text-xs text-ink-700">
            Names the transcriber should spell correctly: council members, commissioners, staff, streets, developments, one per line or separated by commas.
            It only guides spelling; it is never added to a transcript. Use names exactly as the town or county prints them.
          </p>
          <textarea name="glossary" defaultValue={glossary} rows={5} maxLength={2000} className="w-full rounded-lg border border-rule bg-white px-3 py-2 text-sm" />
          <SubmitButton pendingText="Saving…" className="rounded border border-ink-950 px-3 py-1.5 text-ink-950">Save spelling list</SubmitButton>
        </form>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Account">
          <dl className="grid grid-cols-3 gap-y-2 text-sm">
            <dt className="text-ink-400">Email</dt>
            <dd className="col-span-2">{user?.email}</dd>
            <dt className="text-ink-400">Time zone</dt>
            <dd className="col-span-2">{user?.timezone}</dd>
            <dt className="text-ink-400">Daily briefing</dt>
            <dd className="col-span-2">8:00 AM Eastern</dd>
            <dt className="text-ink-400">Environment</dt>
            <dd className="col-span-2 capitalize">{env}</dd>
          </dl>
        </Panel>
        <Panel title="Integrations">
          <ul className="space-y-2 text-sm">
            {configStatus().map((c) => (
              <li key={c.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <StatusDot tone={c.ok ? "good" : "idle"} /> {c.name}
                </span>
                <span className="text-xs text-ink-400">{c.ok ? "configured" : `needed in Phase ${c.phase}`}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

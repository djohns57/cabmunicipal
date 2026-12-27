# Implementation plan and status

The single authoritative plan for the Cabarrus Municipal Intelligence Platform. Product requirements are the owner's directive (project thread, 2026-12-15).

## Architecture

| Concern | Choice | Notes |
| --- | --- | --- |
| Hosting | Vercel, team JPS Enterprise, region iad1 | Fluid compute; cron in `vercel.json` |
| App | Next.js 16 App Router, TypeScript, Tailwind 4 | Cache Components off: all views are per-request |
| Data | Neon Postgres 18 (`cabmunicipal`, us-east-1), Prisma 7 + `@prisma/adapter-neon` | Branch `main` = production, `dev` = preview/local. 7-day point-in-time restore |
| Auth | Single owner. Email + password from env, HS256 session cookie (jose), Postgres rate limit, audit log | `src/proxy.ts` gate plus `requireUser()` in every page |
| AI | Vercel AI SDK through Vercel AI Gateway, OIDC auth (no stored key). Default model `openai/*`; Grok/Claude by changing `AI_MODEL` | Phase 3 |
| Email | Provider interface; Resend first, Gmail OAuth later | Phase 5 |
| Documents | Vercel Blob for original PDFs/HTML snapshots | Phase 2 |
| Transcription | OpenAI Whisper-compatible via provider interface | Phase 6 |
| Scheduling | Vercel Cron (UTC). Briefing cron at 12:00 and 13:00 UTC; code sends only in the 8 AM America/New_York hour | Tested across DST changes |
| Observability | Vercel logs + `ProcessingJob`/`SourceCheck` tables; Sentry evaluated in Phase 7 | |

## Status

**Current phase: 6 — Meeting Intelligence (in progress, 2026-12-16)**

Completed (Phase 1)
- Scaffold, Prisma schema and migration, Neon `main`/`dev`, auth with rate limiting and audit log, 12-section dashboard shell, production deploy. Owner password set by the owner 2026-12-16.

Completed (Phase 2)
- `PoliteFetcher`: identifying user agent, robots.txt per RFC 9309, 2 s spacing per host, 25 s timeout, 40 MB cap. Cloudflare and Akamai blocks are recorded as `INACCESSIBLE` and never circumvented.
- Adapters: `rss`, `link-list`, `html-page` (hashes readable text, so markup churn is not a change).
- Monitor runner `/api/cron/monitor`, every 15 minutes: job key per 15-minute slot (retries reuse it), a `SourceCheck` row per source per run, documents keyed by (source, canonical URL), versions by content hash, originals in private Blob keyed by hash, PDF/HTML text extraction, cross-source duplicate linking, per-run cap on new downloads with backlog carried over.
- Status rules: `MONITORED` only after a recorded success; access blocks and never-successful sources are `FAILING`; transient errors on a healthy source are `DEGRADED`, then `FAILING` after 3.
- Registry: access notes per source; Harrisburg News Flash RSS added. UI: source health summary, per-source check history and documents, Public Notices list, document page with provenance and archived original (signed-in only).
- `main` branch created 2026-12-16 (owner approved).

Completed (Phase 3)
- Analysis via AI SDK `generateObject` through AI Gateway (`AI_MODEL`, default `openai/gpt-5-mini`), structured output validated by zod.
- Facts (`whatHappened`, verbatim `supportingQuote`) are stored apart from AI interpretation (`whyItMatters`, `implications`), which the UI labels "AI analysis".
- Every quote is checked against the source text; an unverifiable quote downgrades the item to `UNVERIFIED`, low confidence, never `CRITICAL`. Unparseable dates are dropped.
- Changed pages are analyzed on their added lines only. One analysis per document version (`analyze:<versionId>`), items keyed by version + headline.
- `/api/cron/analyze` at :07/:22/:37/:52. Feed (priority/category filters), Search (items + full document text), Calendar (dates stated in sources).
- Blob now authenticates with Vercel OIDC + `BLOB_STORE_ID`; `/api/health` reports storage.
- Production deploys from `main` (owner set GitHub default and Vercel production branch 2026-12-16).

Completed (Phase 4, code)
- Trackable items: zoning, development, hearings, transportation, utilities, budget and economic development items that are proposals or high/critical priority (never unverified ones).
- Candidate issues scored by shared case/parcel identifiers, then word overlap; the model decides link / create / none.
- Status changes need a verbatim quote found in the source text; otherwise the event is recorded without a status change. Low-confidence links stay `SUGGESTED` for owner review.
- References `HBG-YYYY-NNNN` / `CAB-YYYY-NNNN`; each item tracked once (`track:<itemId>`), run after analysis in the analyze cron.
- UI: Issues (open / decided), issue page with evidence timeline, owner confirm/reject of suggested links and manual status changes (audited), Development Tracker.
- Not yet verified on production data: the 3 items collected so far are routine and not trackable. Verification waits for source access (hearing notices, agendas).

Completed (Phase 5)
- Daily briefing for the Eastern date, validated before any send; cron :00/:20/:40 of 12 and 13 UTC gated to the 8 AM Eastern hour, so retries stay in that hour and DST needs no change.
- Critical alerts need a verified quote; one alert per item; same-headline repeats within 24 h suppressed.
- Email provider interface: Gmail via OAuth (owner's account, `gmail.send` only, refresh token sealed with AES-256-GCM in `OAuthCredential`); Resend kept as an alternative.
- Send-once: `Notification.idempotencyKey`; a send whose outcome is unknown is not retried blindly.
- Google app published ("In production", unverified, owner's account only) around 02:10 UTC 2026-12-16. Grants made after that have no scheduled expiry; the earlier Testing-status grant lapses about 2026-12-22, and Settings and the briefing say so until the owner reconnects. An expired grant is marked revoked and reported instead of failing silently.
- Public `/about` and `/privacy` pages for the Google consent screen (no sign-in needed).
- Evidence: owner connected Gmail 01:55 UTC; 6 test briefings accepted by the Gmail API (Notification rows SENT with Gmail message ids).

In progress (Phase 6)
- Sources: county Cablecast API (`cablecast` adapter; Commissioners and Board of Education categories) live and `MONITORED`; first run 02:15 UTC found 38 shows and created 35 meetings. Commissioner shows publish no video file; Board of Education shows have MP4s without captions. Shows of other counties' boards (Rowan) are not linked as Cabarrus meetings.
- YouTube: `youtube.com/robots.txt` disallows the public channel feeds (first run recorded `BLOCKED_BY_ROBOTS`), so both channels use the official YouTube Data API (`youtube-api` adapter, owner added `YOUTUBE_API_KEY`). 02:45 UTC run: both `SUCCESS_CHANGED`, 25 uploads each; Harrisburg Town Council and Cabarrus Commissioner meetings now linked by date (Commissioner meetings carry both the Cablecast and YouTube records). YouTube video is never downloaded.
- Meetings come only from official records naming the body and date (from the publisher's title, else the air date). Start times are not published, so pages show dates only. Video listings are not sent to AI analysis.
- Meetings page and meeting detail page (recording, source records, agenda items, transcript).
- Transcription pipeline built (owner chose 2026-12-16 to transcribe Board of Education video): ffmpeg windows through a loopback Range proxy, Whisper via AI Gateway, one job per 20-minute window, 360 audio-minutes/day cap, no speaker identification. First production run 02:45 UTC stopped correctly at the robots check: `reflect-cabarrus.cablecast.tv/robots.txt` says "Media is off-limits to everyone". The files also redirect to frontdoor.cabarrus.cablecast.tv (no robots.txt), but using that to bypass the publisher's stated rule would be circumvention, so no recording is transcribed until the county grants permission. (A manual feasibility test before this check downloaded one recording once.)
- Agenda items and outcomes (2026-12-17): the county's public Laserfiche archive (docs.cabarruscounty.us, not behind Akamai, no robots.txt) publishes an official RSS feed per folder. New `laserfiche-folder` adapter follows the newest year folders. Sources: Board of Commissioners minutes (2026 through the 2 Nov work session), Planning and Zoning minutes, Planning and Zoning agendas. Commissioners' agendas are not in the archive after 2022, and the county site is blocked, so commissioner items come from adopted minutes (usually a month or two after the meeting).
- Files are Word (.docx, read directly) or PDF. Scanned PDFs (no text layer) are read by OCR with the AI model when the source allows it (`adapterConfig.ocr`); the version's `extractorVersion` says `ocr-1 <model>`. Job keys `ocr:<versionId>`.
- Agenda extraction (`agenda:<versionId>`, prompt `agenda-1`) runs hourly in the transcribe cron for agendas/minutes linked to a meeting. Every title, excerpt, outcome quote and vote wording must be found verbatim in the text; an outcome without a found quote is stored as UNKNOWN, and an agenda never sets an outcome.
- Not available: Board of Education agendas/minutes (no reachable source), Harrisburg minutes (the town's CivicClerk portal publishes agendas only so far), YouTube captions (downloadable only by the channel owner), Cablecast chapters/captions (none published). The meeting page states the specific reason for each gap.

Started (Phase 7)
- Daily briefing lists meeting recordings posted in the period (meetings held in the last 14 days only, so tonight's backfill doesn't flood it) and warns when monitoring has not completed a run in 3 hours.
- Operational self-checks after every analyze run: stalled monitor (>2 h), briefing not sent by 10-11 AM Eastern (with the validation errors; not on setup day), 5+ jobs exhausting retries in 24 h. Each emails the owner at most once per day. Two false alarms on the first night (a "briefing not sent" for 2026-12-15, the day before the first briefing, and "analysis stalled" during a normal quiet period) led to removing the idle-analysis check and narrowing the briefing window.
- First scheduled briefing sent 2026-12-16 8:00:25 AM Eastern (Briefing SENT, Notification `briefing:2026-12-16` SENT via Gmail).
- `/api/health` also reports monitor freshness.
- Backups: Neon Launch plan point-in-time restore (project hidden-glitter-58754697); originals in private Blob keyed by content hash.

Email subscriptions as a source (owner's choice 2026-12-17: dedicated inbox)
- `gmail-notices` adapter reads a separate Google account connected read-only (`gmail.readonly`, provider `google-notices`); connecting the briefing-sending account here is refused.
- A message is stored only if Gmail's own Authentication-Results (mx.google.com) show DMARC or DKIM pass for an allowed official domain (harrisburgnc.gov, cabarruscounty.us) or for the government's mailing service (CivicPlus, GovDelivery/Granicus, Everbridge, Constant Contact, Mailchimp) with the town or county named. Skipped messages are counted on the source check.
- Two sources, checked every 15 minutes; notices are analyzed like any document. They stay FAILING until the owner connects the inbox and subscribes (steps in Settings).

Blocked
- Harrisburg website (4 sources): Cloudflare returns 403 to every automated request, robots.txt included. Only the RSS feeds respond. Harrisburg IT (2026-12-18) confirmed no allowlist is possible (CivicPlus controls Cloudflare) and pointed to the RSS feeds and the CivicClerk portal.
- Cabarrus open data portal (data.cabarruscounty.us, ArcGIS Hub), checked 2026-12-18: its RSS/DCAT feeds list GIS datasets only (496: zoning, parcels, floodplain, districts, a static permits-and-cases snapshot last edited July 2026). No agendas, minutes, news or meeting records. Added as a daily source of newly published datasets (rss `maxAgeDays: 30`); robots.txt Crawl-delay 60 is respected (one request a day). Permit and planning cases live in the county's Accela portal (aca-prod.accela.com/CABARRUS), not wired.
- Transcripts from caption files (2026-12-22): YouTube channel-permission roles cannot use the YouTube API, so captions can't be downloaded without the owner. The town was asked to email each meeting's caption file; a .srt/.vtt/.sbv attachment from a verified harrisburgnc.gov sender becomes the Town Council meeting's transcript (date from file name or subject).
- Owner transcripts (2026-12-22, Derek approved paid transcription of about $1 per meeting): on any meeting page the owner can (a) upload an MP4/MP3/WAV/M4A recording (up to 4 GB, straight from the browser to the private Blob store) which the transcribe cron (now :05, :25, :45) sends to OpenAI whisper-1, about $0.006 per minute; `Transcript.billedSeconds` records the billed audio, and the Meetings page shows this month's cost per government; or (b) import a free .srt/.vtt/.sbv/.txt transcript (origin `import`, labelled "owner import"). A spelling list on Settings (AppSetting `transcribe.glossary`) is given to the transcriber as a prompt; it only guides spelling. Machine and imported transcripts are labelled as not official records.
- Recording share links (2026-12-22): Google Drive, OneDrive/SharePoint, Dropbox, Box and WeTransfer links in verified town emails (harrisburgnc.gov and now harrisburgnc.org senders) are listed on the Meetings page for the owner to download and upload; the app does not fetch them (they usually need a browser and a sign-in).
- Motions and votes from transcripts (2026-12-22, Derek's item 4, started once the first transcript existed): the transcribe cron reads each completed transcript once (job `motions:<transcriptId>:motions-1`, gpt-5-mini) and stores `TranscriptMotion` rows: motion wording, vote call and result, each a verbatim quote found in the transcript near the motion's time, else dropped or shown as "result not heard". Movers, seconders and individual votes are never recorded (transcripts don't identify speakers). Each motion is matched to an agenda item when the subject clearly matches, and compared with the adopted minutes' outcome where minutes exist ("matches" / "DIFFERS"). Shown on the meeting page with a link to the moment in the transcript and on YouTube; the briefing lists them for meetings held in the last 14 days, labelled machine-read and not official.
- Third-party YouTube captions (2026-12-22, approved by Derek as an interim source): the transcribe cron asks youtube-transcript.ai (key in the `YT_TRANSCRIPT_API_KEY` env var; MCP `get_youtube_transcript` over HTTP) for the captions of town and county YouTube meeting videos that have no transcript, newest first, at most `YT_TRANSCRIPT_DAILY` (10) requests per UTC day, one try per request per day (jobs `ytcap:<videoId>:<offset>`). Stored as origin `third-party-captions`, labelled unofficial; a video without captions gets a failed record and the meeting page still offers import and upload. Settings shows key status and today's usage.
- City of Concord (2026-12-22, Derek asked to add it): new area `concord`, organization `city-of-concord`, meeting body `CITY_COUNCIL` and intelligence category `CITY_COUNCIL` (analysis prompt p3-2 covers Concord). Sources: Council Agenda table (`concord-council` adapter: agendas and minutes PDFs, packets skipped), Planning & Zoning meeting pages (`concord-pz`), and the city's YouTube channel @ConcordNC1. concordnc.gov robots.txt allows all agents; content signals say ai-train=no (we never train). Briefing: Concord items get their own "City of Concord" section after Harrisburg and county items, capped at 15; Settings can limit it to items that touch Harrisburg or the county. Third-party YouTube captions are fetched Harrisburg first, then county, then Concord.
- Retired sources (2026-12-23, Derek chose on a decision card): six blocked pages whose content arrives through working sources are set `active: false` in the registry (Harrisburg main website, agendas & minutes page, releases page, council videos page; county Planning page; CabCoALERT information page). Still checked and failing, because they cover real gaps: county commissioner meetings (current agendas) and county public notices.
- Kannapolis, Mount Pleasant, Midland (2026-12-27, Derek asked to add the other Cabarrus cities): sources kannapolis-civicclerk (CivicClerk API, agenda packets only, as the city publishes no separate agendas or minutes), kannapolis-pz-minutes, kannapolis-youtube (council playlist), mount-pleasant-board, mount-pleasant-planning, midland-documents (one sectioned Revize page). All verified reachable from a Vercel Sandbox, robots.txt allows. Each city gets its own briefing section after Concord (small towns share a 15-item cap); issue prefixes KAN, MTP, MID; caption fetches rank after Concord. Not added: Locust (mostly in Stanly County; only a sliver is in Cabarrus), Mount Pleasant and Midland videos (no channel found), Kannapolis pre-2023 NovusAgenda archive.
- Place tabs (2026-12-27, Derek approved): one row of underlined tabs (All places, Harrisburg, Cabarrus County, Concord, ...) under the title on Feed, Meetings, Calendar, Issues, Development and Search. Items match by area tag or by publisher; meetings and documents by organization; issues by area. The choice is kept in a cookie (set by the proxy from `?place=`) and in the URL. A place's tab appears only once it has an active source with a successful check (`livePlaces`). Feed priority and category filters are now dropdowns.
- Search (2026-12-22): also searches transcript passages (linking to the moment in the meeting), agenda items and outcomes, and shows a snippet of each matching document.
- Harrisburg added 2026-12-18: RSS feeds for the Town Meetings calendar (CID 27), Planning & Zoning and Board of Adjustment Agenda Center (ModID 65, CID 6 and 5), Alert Center (ModID 63); and the CivicClerk portal's public API (`civicclerk` adapter, `harrisburgnc.api.civicclerk.com/v1`), which stores each published Agenda (and Minutes, once published) as a meeting-linked PDF so agenda items are extracted hourly. Agenda packets are skipped. Its robots.txt allows all but named AI-training bots; content signals say ai-train=no, use=reference, and the app only reads and cites.
- Cabarrus County (4 sources): Akamai returns 403 to Vercel Functions, though the same request from a Vercel Sandbox gets 200. Owner chose (2026-12-16): request access from county/town IT (drafts given to owner) and use email subscriptions meanwhile (Phase 5).
- Owner to remove the now-unused `BLOB_READ_WRITE_TOKEN` variable in Vercel (flagged as a readable secret).

Next implementation task
- First scheduled briefing: 2026-12-16 8:00 AM Eastern. Phase 6: ask county IT for permission to transcribe Cablecast recordings and to allowlist the monitor. Verify the first archive minutes, OCR and agenda extraction in production. Static IPs ($100/month) awaiting owner decision.

Test evidence (2026-12-16)
- Phase 3 production run 00:22 UTC: 3 News Flash documents analyzed, 3 items, all quotes verified; one model-supplied date (\"1214-28-28\") rejected by validation. ~2.3k tokens per document.
- `/api/health` on production: database ok, storage ok (OIDC).
- Local: typecheck, lint, 85/85 tests, `next build` pass.
- Production cron run 00:00 UTC: Harrisburg News Flash `SUCCESS_CHANGED` (HTTP 200, 3 items, 3 new documents, status `MONITORED`); 4 Harrisburg pages `INACCESSIBLE` (Cloudflare 403); 4 Cabarrus pages `INACCESSIBLE` (HTTP 403).

Test evidence (2026-12-15, Phase 1)
- Vercel build runs `prisma migrate deploy` + seed; live Playwright checks of login, redirects, 401s, headers and pages at 1440px and 390px.

## Phase checklist

- [x] 1 Foundation — deployed foundation 
- [x] 2 Source Monitoring — built and running; 8 of 9 sources blocked by publisher bot protection (decision pending)
- [x] 3 Intelligence Analysis — live; limited by source access
- [~] 4 Issue Lifecycle Tracking — deployed; end-to-end check waits for trackable source data
- [x] 5 Email and Alerts — live via Gmail; Google app published 2026-12-16
- [~] 6 Meeting Intelligence — county meetings live from Cablecast; YouTube, agendas and transcription pending
- [~] 7 Production Hardening — self-checks and alerting started

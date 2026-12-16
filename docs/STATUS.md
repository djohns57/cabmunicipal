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

**Current phase: 2 — Source Monitoring (built and deployed; most sources blocked by the publishers' bot protection)**

Completed (Phase 1)
- Scaffold, Prisma schema and migration, Neon `main`/`dev`, auth with rate limiting and audit log, 12-section dashboard shell, production deploy. Owner password set by the owner 2026-12-16.

Completed (Phase 2)
- `PoliteFetcher`: identifying user agent, robots.txt per RFC 9309, 2 s spacing per host, 25 s timeout, 40 MB cap. Cloudflare and Akamai blocks are recorded as `INACCESSIBLE` and never circumvented.
- Adapters: `rss`, `link-list`, `html-page` (hashes readable text, so markup churn is not a change).
- Monitor runner `/api/cron/monitor`, every 15 minutes: job key per 15-minute slot (retries reuse it), a `SourceCheck` row per source per run, documents keyed by (source, canonical URL), versions by content hash, originals in private Blob keyed by hash, PDF/HTML text extraction, cross-source duplicate linking, per-run cap on new downloads with backlog carried over.
- Status rules: `MONITORED` only after a recorded success; access blocks and never-successful sources are `FAILING`; transient errors on a healthy source are `DEGRADED`, then `FAILING` after 3.
- Registry: access notes per source; Harrisburg News Flash RSS added. UI: source health summary, per-source check history and documents, Public Notices list, document page with provenance and archived original (signed-in only).
- `main` branch created 2026-12-16 (owner approved).

Blocked
- Harrisburg website (4 sources): Cloudflare returns 403 to every automated request, robots.txt included. Only the RSS feeds respond.
- Cabarrus County (4 sources): Akamai returns 403 to Vercel Functions, though the same request from a Vercel Sandbox gets 200. Owner decision pending: request access from county/town IT (recommended), email subscriptions, or rerouting (not recommended).
- Owner to set GitHub default branch and Vercel production branch to `main` (not settable from the build environment).

Next implementation task
- Phase 3: AI analysis of collected documents (fact / proposal / AI interpretation separated), via AI SDK + Gateway.

Test evidence (2026-12-16)
- Local: typecheck, lint, 41/41 tests, `next build` pass.
- Production cron run 00:00 UTC: Harrisburg News Flash `SUCCESS_CHANGED` (HTTP 200, 3 items, 3 new documents, status `MONITORED`); 4 Harrisburg pages `INACCESSIBLE` (Cloudflare 403); 4 Cabarrus pages `INACCESSIBLE` (HTTP 403).

Test evidence (2026-12-15, Phase 1)
- Vercel build runs `prisma migrate deploy` + seed; live Playwright checks of login, redirects, 401s, headers and pages at 1440px and 390px.

## Phase checklist

- [x] 1 Foundation — deployed foundation 
- [x] 2 Source Monitoring — built and running; 8 of 9 sources blocked by publisher bot protection (decision pending)
- [ ] 3 Intelligence Analysis
- [ ] 4 Issue Lifecycle Tracking
- [ ] 5 Email and Alerts
- [ ] 6 Meeting Intelligence
- [ ] 7 Production Hardening

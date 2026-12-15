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

**Current phase: 1 — Foundation**

Completed
- Repository scaffold, Prisma schema (26 tables) and initial migration.
- Neon project with `main` and `dev` branches.
- Auth: login, session cookie, logout, rate limiting, audit log, security headers.
- Dashboard shell with all 12 sections; Overview, Sources and Settings read live data; other sections state which phase makes them operational.
- Source registry seeded with the 8 official sources from the directive (status `NOT_IMPLEMENTED`).
- Tests: 23 passing (DST-safe briefing hour, session tokens, cron auth, schema uniqueness constraints on PGlite, registry).

In progress
- Vercel project, environment variables, first deployment.

Blocked
- None.

Outstanding defects
- None known.

Next implementation task
- Phase 2: verify each source's access method and robots.txt, build adapters, monitoring cron, Blob storage of originals, text extraction, change detection and source health.

Test evidence
- See the latest deployment notes in the project thread.

## Phase checklist

- [ ] 1 Foundation — deployed foundation
- [ ] 2 Source Monitoring
- [ ] 3 Intelligence Analysis
- [ ] 4 Issue Lifecycle Tracking
- [ ] 5 Email and Alerts
- [ ] 6 Meeting Intelligence
- [ ] 7 Production Hardening

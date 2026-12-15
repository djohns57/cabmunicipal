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

- Vercel project `cabmunicipal` (team JPS Enterprise), production at https://cabmunicipal-jps-enterprise.vercel.app. Private Blob store `cabmunicipal-documents` connected.

In progress
- None.

Blocked
- Owner sign-in: the owner sets `ADMIN_PASSWORD` (sensitive) in Vercel, replacing the temporary verification password, then redeploys.
- No `main` branch yet: production builds from the repository default branch (`claude/project-thread-0sl6jg`). Needs owner approval to create `main`.

Outstanding defects
- Fixed: a failed sign-in cleared the email field (React form reset), blocking the next attempt.

Next implementation task
- Phase 2: verify each source's access method and robots.txt, build adapters, monitoring cron, Blob storage of originals, text extraction, change detection and source health.

Test evidence (2026-12-15)
- Local: `typecheck`, `lint`, 23/23 tests, `next build` all pass.
- Vercel build runs `prisma migrate deploy` + seed: production DB shows migration `20261215000000_init` finished, 27 tables, 8 sources, 2 organizations, 4 areas.
- Live checks (Playwright in a Vercel Sandbox against production): `/api/health` → `{"status":"ok","database":"ok"}`; `/sources` signed out → redirect to `/login?next=/sources`; wrong password → "Email or password is incorrect." and an audit row; correct password → signed in; Overview, Sources, Settings and Feed render (desktop 1440px and mobile 390px); unauthenticated `/api/*` → 401; security headers present.

## Phase checklist

- [x] 1 Foundation — deployed foundation (owner sign-in pending)
- [ ] 2 Source Monitoring
- [ ] 3 Intelligence Analysis
- [ ] 4 Issue Lifecycle Tracking
- [ ] 5 Email and Alerts
- [ ] 6 Meeting Intelligence
- [ ] 7 Production Hardening

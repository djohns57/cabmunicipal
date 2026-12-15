# Rules for coding agents

1. **No invented data.** Every intelligence item, issue event, meeting outcome, vote, date or quote traces to a stored document version from a named source. Missing data shows as a gap, never a guess. Synthetic values live only in `tests/`; rows written by integration tests set `isTest = true`.
2. **Evidence is append-only.** `Document`, `DocumentVersion`, `SourceCheck`, `IssueEvent` and `Transcript` rows are never edited to change what a source said. A changed page is a new `DocumentVersion`.
3. **AI output is labeled.** Anything a model wrote records `aiModel` and `promptVersion`, and is shown as AI analysis, not fact. AI may *suggest* issue matches (`IssueMatchStatus.SUGGESTED`); it never merges issues.
4. **Idempotent jobs.** Every cron run, alert and email has a unique idempotency key in the schema. A retry must never create a duplicate row or send a duplicate email.
5. **Sources fail loudly.** A source that is unreachable or changed shape records a FAILED `SourceCheck` and bumps `consecutiveFailures`. Never treat a failed check as "no change", and never mark a source MONITORED until its adapter has recorded a successful check.
6. **Migrations are append-only.** Never edit a migration that has run anywhere. Change `prisma/schema.prisma` and add a new migration. (Port 5432 is blocked in Claude's sandbox: generate SQL with `prisma migrate diff`; Vercel's build runs `prisma migrate deploy`.)
7. **Say which database.** Scripts print their target host before writing.
8. **Secrets stay server-side.** No secret in client components or `NEXT_PUBLIC_*`. Settings shows whether a variable is set, never its value.
9. **Honest UI.** A section without a working pipeline says so; it never shows sample content. The phase of each section lives in `src/lib/nav.ts`.
10. One plan and status report: `docs/STATUS.md`. Update it; do not add other planning docs.
11. Before reporting done: `npm run typecheck && npm test && npm run lint && npm run build`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

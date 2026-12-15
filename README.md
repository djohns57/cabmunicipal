# Cabarrus Municipal Intelligence Platform

Monitors official Harrisburg and Cabarrus County, NC government sources and turns them into traceable intelligence, issue tracking and a daily 8:00 AM Eastern briefing.

- Plan and status: [`docs/STATUS.md`](docs/STATUS.md)
- Rules for contributors and agents: [`AGENTS.md`](AGENTS.md)

## Local development

```bash
cp .env.example .env   # fill in values (Neon dev branch, never production)
npm install            # also generates the Prisma client
npm run dev
```

Checks: `npm run typecheck && npm test && npm run lint && npm run build`.

Deployments run `prisma migrate deploy`, the idempotent registry seed, then `next build` (`npm run vercel-build`).

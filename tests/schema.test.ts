// Applies the real migration SQL to an in-memory Postgres (PGlite) and checks
// the constraints that make retries idempotent.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const dir = join(process.cwd(), "prisma/migrations");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  for (const m of readdirSync(dir).filter((d) => !d.endsWith(".toml")).sort()) {
    await db.exec(readFileSync(join(dir, m, "migration.sql"), "utf8"));
  }
  await db.exec(`
    INSERT INTO "Organization" (id, slug, name, type) VALUES ('o1', 'town', 'Town', 'MUNICIPALITY');
    INSERT INTO "Source" (id, slug, name, "organizationId", url, category, "retrievalMethod", reliability, "updatedAt")
      VALUES ('s1', 'src', 'Src', 'o1', 'https://example.gov', 'PUBLIC_NOTICES', 'HTML_LIST', 'OFFICIAL_PRIMARY', now());
    INSERT INTO "User" (id, email, "updatedAt") VALUES ('u1', 'a@b.c', now());
  `);
});

const insertDoc = (id: string) =>
  db.query(`INSERT INTO "Document" (id, "sourceId", "canonicalUrl", title, kind) VALUES ($1, 's1', 'https://example.gov/n/1', 'Notice', 'PUBLIC_NOTICE')`, [id]);

describe("schema constraints", () => {
  it("creates every model's table", async () => {
    const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`);
    expect(r.rows[0].n).toBeGreaterThanOrEqual(25);
  });

  it("rejects the same document URL twice from one source", async () => {
    await insertDoc("d1");
    await expect(insertDoc("d2")).rejects.toThrow(/unique/i);
  });

  it("stores one version per distinct content hash", async () => {
    const v = `INSERT INTO "DocumentVersion" (id, "documentId", "contentHash") VALUES ($1, 'd1', $2)`;
    await db.query(v, ["v1", "hash-a"]);
    await db.query(v, ["v2", "hash-b"]);
    await expect(db.query(v, ["v3", "hash-a"])).rejects.toThrow(/unique/i);
  });

  it("blocks a second notification with the same idempotency key", async () => {
    const n = `INSERT INTO "Notification" (id, "userId", "idempotencyKey", provider) VALUES ($1, 'u1', 'briefing:2026-12-16', 'resend')`;
    await db.query(n, ["n1"]);
    await expect(db.query(n, ["n2"])).rejects.toThrow(/unique/i);
  });

  it("allows only one briefing per Eastern date", async () => {
    const b = `INSERT INTO "Briefing" (id, "briefingDate", "periodStart", "periodEnd") VALUES ($1, '2026-12-16', now(), now())`;
    await db.query(b, ["b1"]);
    await expect(db.query(b, ["b2"])).rejects.toThrow(/unique/i);
  });

  it("blocks a duplicate processing job run", async () => {
    const j = `INSERT INTO "ProcessingJob" (id, type, "idempotencyKey") VALUES ($1, 'monitor', 'monitor:2026-12-16T13:00')`;
    await db.query(j, ["j1"]);
    await expect(db.query(j, ["j2"])).rejects.toThrow(/unique/i);
  });
});

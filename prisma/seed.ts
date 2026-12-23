// Idempotent registry seed: upserts areas, organizations and sources by slug.
// It updates registry-owned source fields but never monitoring state, documents or intelligence.
import { PrismaNeon } from "@prisma/adapter-neon";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { AREAS, ORGANIZATIONS, SOURCES } from "./registry";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env: use the ambient environment (Vercel build)
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
console.log(`[seed] target: ${new URL(url).host} (${process.env.VERCEL_ENV ?? "local"})`);

const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });

const areaIds: Record<string, string> = {};
for (const a of AREAS) {
  const row = await db.geographicArea.upsert({
    where: { slug: a.slug },
    update: { name: a.name, type: a.type, parentId: a.parent ? areaIds[a.parent] : null },
    create: { slug: a.slug, name: a.name, type: a.type, parentId: a.parent ? areaIds[a.parent] : null },
  });
  areaIds[a.slug] = row.id;
}

const orgIds: Record<string, string> = {};
for (const o of ORGANIZATIONS) {
  const row = await db.organization.upsert({
    where: { slug: o.slug },
    update: { name: o.name, type: o.type, website: o.website, areaId: areaIds[o.area] },
    create: { slug: o.slug, name: o.name, type: o.type, website: o.website, areaId: areaIds[o.area] },
  });
  orgIds[o.slug] = row.id;
}

let created = 0;
for (const s of SOURCES) {
  // Registry-owned fields. Monitoring state is never touched here.
  const owned = {
    name: s.name,
    organizationId: orgIds[s.org],
    url: s.url,
    category: s.category,
    retrievalMethod: s.method,
    checkIntervalMinutes: s.intervalMinutes,
    reliability: s.reliability,
    adapterKey: s.adapterKey,
    adapterConfig: (s.adapterConfig as Prisma.InputJsonObject | undefined) ?? Prisma.DbNull,
    accessNotes: s.accessNotes,
    accessVerifiedAt: new Date(`${s.accessVerifiedAt}T00:00:00Z`),
    active: s.active ?? true,
  };
  const existing = await db.source.findUnique({ where: { slug: s.slug } });
  const row = existing
    ? await db.source.update({ where: { slug: s.slug }, data: owned })
    : await db.source.create({ data: { slug: s.slug, ...owned } });
  if (!existing) created++;
  await db.sourceArea.deleteMany({ where: { sourceId: row.id, areaId: { notIn: s.areas.map((a) => areaIds[a]) } } });
  for (const a of s.areas) {
    await db.sourceArea.upsert({
      where: { sourceId_areaId: { sourceId: row.id, areaId: areaIds[a] } },
      update: {},
      create: { sourceId: row.id, areaId: areaIds[a] },
    });
  }
}

console.log(`[seed] areas ${AREAS.length}, organizations ${ORGANIZATIONS.length}, sources ${SOURCES.length} (${created} new)`);
await db.$disconnect();

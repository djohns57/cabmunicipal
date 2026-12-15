// Idempotent registry seed: upserts areas, organizations and sources by slug.
// It never touches monitoring state, documents or intelligence.
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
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
  const existing = await db.source.findUnique({ where: { slug: s.slug } });
  if (existing) continue; // registry rows are edited in the app after creation
  await db.source.create({
    data: {
      slug: s.slug,
      name: s.name,
      organizationId: orgIds[s.org],
      url: s.url,
      category: s.category,
      retrievalMethod: s.method,
      checkIntervalMinutes: s.intervalMinutes,
      reliability: s.reliability,
      areas: { create: s.areas.map((a) => ({ areaId: areaIds[a] })) },
    },
  });
  created++;
}

console.log(`[seed] areas ${AREAS.length}, organizations ${ORGANIZATIONS.length}, sources created ${created} of ${SOURCES.length}`);
await db.$disconnect();

import { list } from "@vercel/blob";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Public liveness probe. Reports only up/down, never data.
export async function GET() {
  const started = Date.now();
  const [database, storage] = await Promise.all([
    db.$queryRaw`SELECT 1`.then(() => "ok", () => "unreachable"),
    process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN
      ? list({ limit: 1 }).then(() => "ok", () => "unreachable")
      : Promise.resolve("not configured"),
  ]);
  const ok = database === "ok";
  // Freshness of the scheduled monitor (no data, just whether the pipeline is moving).
  const lastMonitor = ok
    ? await db.processingJob.findFirst({ where: { type: "monitor", status: "SUCCEEDED" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } }).catch(() => null)
    : null;
  const monitor = !lastMonitor?.finishedAt ? "unknown" : Date.now() - lastMonitor.finishedAt.getTime() < 2 * 3_600_000 ? "fresh" : "stale";
  return Response.json(
    { status: ok && storage === "ok" && monitor === "fresh" ? "ok" : ok ? "degraded" : "down", database, storage, monitor, latencyMs: Date.now() - started },
    { status: ok ? 200 : 503 },
  );
}

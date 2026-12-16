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
  return Response.json(
    { status: ok && storage === "ok" ? "ok" : ok ? "degraded" : "down", database, storage, latencyMs: Date.now() - started },
    { status: ok ? 200 : 503 },
  );
}

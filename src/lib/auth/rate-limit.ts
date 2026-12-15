import "server-only";
import { db } from "@/lib/db";

/**
 * Fixed-window limiter stored in Postgres so it holds across serverless
 * instances. Returns true when the attempt is allowed.
 */
export async function consumeRateLimit(key: string, limit: number, windowSeconds: number, now = new Date()) {
  const windowStart = new Date(now.getTime() - windowSeconds * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimitBucket" ("key", "count", "windowStart")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."windowStart" < ${windowStart} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimitBucket"."windowStart" < ${windowStart} THEN ${now} ELSE "RateLimitBucket"."windowStart" END
    RETURNING "count"`;
  return (rows[0]?.count ?? limit + 1) <= limit;
}

import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";
import { PLACE_COOKIE, PLACES, resolvePlace, type Place } from "./places";

/** Places with at least one active source that has had a successful check. */
export const livePlaces = cache(async (): Promise<Place[]> => {
  const orgs = await db.organization.findMany({
    where: { slug: { in: PLACES.map((p) => p.org) }, sources: { some: { active: true, lastSuccessAt: { not: null } } } },
    select: { slug: true },
  });
  const ok = new Set(orgs.map((o) => o.slug));
  return PLACES.filter((p) => ok.has(p.org));
});

/** The page's place filter: ?place= first, then the remembered choice. */
export async function currentPlace(param: string | undefined): Promise<{ place: Place | null; live: Place[] }> {
  const live = await livePlaces();
  const cookie = (await cookies()).get(PLACE_COOKIE)?.value;
  return { place: resolvePlace(param, cookie, live), live };
}

// Places the app can be filtered by. A place's tab shows only once it has a
// working source (an active source with a successful check), so a place we
// don't collect from yet never looks covered.
import type { Prisma } from "@/generated/prisma/client";

export type Place = { slug: string; label: string; org: string };

/** Display order: Harrisburg first. Add a city here when its sources are added. */
export const PLACES: Place[] = [
  { slug: "harrisburg", label: "Harrisburg", org: "town-of-harrisburg" },
  { slug: "cabarrus-county", label: "Cabarrus County", org: "cabarrus-county" },
  { slug: "concord", label: "Concord", org: "city-of-concord" },
  { slug: "kannapolis", label: "Kannapolis", org: "city-of-kannapolis" },
  { slug: "mount-pleasant", label: "Mount Pleasant", org: "town-of-mount-pleasant" },
  { slug: "midland", label: "Midland", org: "town-of-midland" },
];

export const PLACE_COOKIE = "place";

/** The place in the URL (?place=), else the remembered one; "all" or unknown means no filter. */
export function resolvePlace(param: string | undefined, cookie: string | undefined, live: Place[]): Place | null {
  const v = param ?? cookie;
  return live.find((p) => p.slug === v) ?? null;
}

/** Intelligence items about a place: tagged with it (impact) or published by it (source). */
export function itemWhere(place: Place | null): Prisma.IntelligenceItemWhereInput {
  if (!place) return {};
  return {
    OR: [
      { areas: { some: { area: { slug: place.slug } } } },
      { sources: { some: { isPrimary: true, document: { source: { organization: { slug: place.org } } } } } },
    ],
  };
}

export function issueWhere(place: Place | null): Prisma.IssueWhereInput {
  return place ? { area: { slug: place.slug } } : {};
}

export function meetingWhere(place: Place | null): Prisma.MeetingWhereInput {
  return place ? { organization: { slug: place.org } } : {};
}

export function documentWhere(place: Place | null): Prisma.DocumentWhereInput {
  return place ? { source: { organization: { slug: place.org } } } : {};
}

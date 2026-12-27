// Pure briefing helpers (no database), importable from tests.
export const CONCORD_ORG = "city-of-concord";
/**
 * The other Cabarrus cities, in briefing order, each with its own section after
 * Harrisburg and county items. Concord has its own daily cap; the smaller towns share one.
 */
export const OTHER_CITIES: { org: string; name: string }[] = [
  { org: "city-of-concord", name: "City of Concord" },
  { org: "city-of-kannapolis", name: "City of Kannapolis" },
  { org: "town-of-mount-pleasant", name: "Town of Mount Pleasant" },
  { org: "town-of-midland", name: "Town of Midland" },
];
/** AppSetting: "all" (default) or "relevant" (only other-city items that touch Harrisburg or the county). Key kept from when Concord was the only other city. */
export const CONCORD_SCOPE_KEY = "briefing.concordScope";

/** Another city's item is "relevant" when it is tagged with or names Harrisburg or the county. */
export function touchesHarrisburgOrCounty(i: { areas: { area: { slug: string } }[]; headline: string; whatHappened: string }): boolean {
  if (i.areas.some((a) => a.area.slug === "harrisburg" || a.area.slug === "cabarrus-county")) return true;
  return /harrisburg|cabarrus county|county commission/i.test(`${i.headline} ${i.whatHappened}`);
}


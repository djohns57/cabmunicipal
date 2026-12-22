// Pure briefing helpers (no database), importable from tests.
export const CONCORD_ORG = "city-of-concord";
/** AppSetting: "all" (default) or "relevant" (only Concord items that touch Harrisburg or the county). */
export const CONCORD_SCOPE_KEY = "briefing.concordScope";

/** A Concord item is "relevant" when it is tagged with or names Harrisburg or the county. */
export function touchesHarrisburgOrCounty(i: { areas: { area: { slug: string } }[]; headline: string; whatHappened: string }): boolean {
  if (i.areas.some((a) => a.area.slug === "harrisburg" || a.area.slug === "cabarrus-county")) return true;
  return /harrisburg|cabarrus county|county commission/i.test(`${i.headline} ${i.whatHappened}`);
}


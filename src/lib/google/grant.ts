// Gmail grant lifetime. Pure functions, safe to import in tests.
export const TESTING_GRANT_DAYS = 7;

/**
 * When the Google Cloud app moved from Testing to In production (owner's report,
 * 2026-12-16). Grants made while in Testing still lapse after 7 days; grants made
 * after publishing do not. GOOGLE_APP_PUBLISHED_AT overrides; "never" means Testing.
 */
export function appPublishedAt(): Date | null {
  const v = process.env.GOOGLE_APP_PUBLISHED_AT ?? "2026-12-16T02:10:00Z";
  const d = new Date(v);
  return v === "never" || Number.isNaN(d.getTime()) ? null : d;
}

/** The date Google ends this grant, or null when it does not expire on a schedule. */
export function grantExpiry(cred: { grantedAt: Date }): Date | null {
  const published = appPublishedAt();
  if (published && cred.grantedAt >= published) return null;
  return new Date(cred.grantedAt.getTime() + TESTING_GRANT_DAYS * 86400_000);
}

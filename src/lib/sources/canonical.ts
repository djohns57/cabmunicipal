// Canonical URL form used for document identity: https, lowercase host,
// no fragment, no tracking parameters, sorted query.
const TRACKING = /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$)/i;

export function canonicalUrl(input: string, base?: string): string {
  const url = new URL(input, base);
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  if (url.protocol === "http:") url.protocol = "https:";
  const params = [...url.searchParams.entries()].filter(([k]) => !TRACKING.test(k));
  params.sort(([a], [b]) => a.localeCompare(b));
  url.search = new URLSearchParams(params).toString();
  if (url.pathname !== "/" && url.pathname.endsWith("/")) url.pathname = url.pathname.slice(0, -1);
  return url.toString();
}

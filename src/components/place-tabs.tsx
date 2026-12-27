import Link from "next/link";
import type { Place } from "@/lib/places";

/**
 * One row of underlined place tabs under the page title. Links keep the page's
 * other filters; the choice is remembered (cookie set in the proxy) so it carries
 * from page to page, and the URL can be bookmarked. Plain text, no color: color
 * already means priority and evidence type.
 */
export function PlaceTabs({ path, place, live, keep = {} }: { path: string; place: Place | null; live: Place[]; keep?: Record<string, string | undefined> }) {
  if (live.length < 2) return null;
  const href = (slug: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(keep)) if (v) q.set(k, v);
    q.set("place", slug);
    return `${path}?${q}`;
  };
  const tab = (on: boolean) =>
    `-mb-px whitespace-nowrap border-b-2 px-1 pb-2 text-sm ${on ? "border-ink-950 font-semibold text-ink-950" : "border-transparent text-ink-700 hover:text-ink-950"}`;
  const main = live.slice(0, 6);
  const more = live.slice(6);
  return (
    <nav aria-label="Filter by place" className="flex gap-6 overflow-x-auto border-b border-rule">
      <Link href={href("all")} className={tab(!place)} aria-current={!place ? "page" : undefined}>All places</Link>
      {main.map((p) => (
        <Link key={p.slug} href={href(p.slug)} className={tab(place?.slug === p.slug)} aria-current={place?.slug === p.slug ? "page" : undefined}>{p.label}</Link>
      ))}
      {more.length ? (
        <details className="relative pb-2 text-sm text-ink-700">
          <summary className="cursor-pointer list-none">More ▾</summary>
          <div className="absolute z-10 mt-2 flex flex-col gap-1 rounded-lg border border-rule bg-white p-2 shadow">
            {more.map((p) => <Link key={p.slug} href={href(p.slug)} className={place?.slug === p.slug ? "font-semibold" : ""}>{p.label}</Link>)}
          </div>
        </details>
      ) : null}
    </nav>
  );
}

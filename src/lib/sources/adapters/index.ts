import { htmlPageAdapter } from "./html-page";
import { linkListAdapter } from "./link-list";
import { rssAdapter } from "./rss";
import type { SourceAdapter } from "./types";

export const ADAPTERS: Record<string, SourceAdapter> = Object.fromEntries(
  [rssAdapter, linkListAdapter, htmlPageAdapter].map((a) => [a.key, a]),
);

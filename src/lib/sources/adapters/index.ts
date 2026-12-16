import { cablecastAdapter } from "./cablecast";
import { htmlPageAdapter } from "./html-page";
import { linkListAdapter } from "./link-list";
import { rssAdapter } from "./rss";
import { youtubeAdapter } from "./youtube";
import type { SourceAdapter } from "./types";

export const ADAPTERS: Record<string, SourceAdapter> = Object.fromEntries(
  [rssAdapter, linkListAdapter, htmlPageAdapter, cablecastAdapter, youtubeAdapter].map((a) => [a.key, a]),
);

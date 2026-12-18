import { cablecastAdapter } from "./cablecast";
import { htmlPageAdapter } from "./html-page";
import { linkListAdapter } from "./link-list";
import { rssAdapter } from "./rss";
import { gmailNoticesAdapter } from "./gmail-notices";
import { laserficheAdapter } from "./laserfiche";
import { civicClerkAdapter } from "./civicclerk";
import { youtubeAdapter } from "./youtube";
import type { SourceAdapter } from "./types";

export const ADAPTERS: Record<string, SourceAdapter> = Object.fromEntries(
  [rssAdapter, linkListAdapter, htmlPageAdapter, cablecastAdapter, youtubeAdapter, gmailNoticesAdapter, laserficheAdapter, civicClerkAdapter].map((a) => [a.key, a]),
);

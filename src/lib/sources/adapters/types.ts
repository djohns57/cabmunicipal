import type { DocumentKind, MeetingBody } from "@/generated/prisma/client";
import type { PoliteFetcher } from "../fetcher";

/** One document found at a source. `inline` carries content that arrived with the listing. */
export type DiscoveredItem = {
  url: string;
  title: string;
  kind: DocumentKind;
  publishedAt?: Date;
  inline?: { mimeType: string; body: string };
  /** Set when the item is the record of a specific meeting (e.g. its video). */
  meeting?: MeetingRef;
  /** True when the adapter decided this item is not a meeting record: clears an earlier link. */
  notAMeeting?: boolean;
  /** An official caption file for the linked meeting: stored as its transcript. */
  captions?: { segments: { start: number; end: number; text: string; speaker: null }[]; filename: string };
};

export type MeetingRef = {
  body: MeetingBody;
  /** Eastern calendar date, YYYY-MM-DD. */
  date: string;
  title: string;
  videoUrl?: string;
};

export type AdapterContext = {
  fetcher: PoliteFetcher;
  sourceUrl: string;
  config: Record<string, unknown>;
};

export type Discovery = { items: DiscoveredItem[]; httpStatus: number; /** Recorded on the check, e.g. skipped messages. */ note?: string };

export interface SourceAdapter {
  key: string;
  description: string;
  discover(ctx: AdapterContext): Promise<Discovery>;
}

export function str(config: Record<string, unknown>, key: string, fallback?: string): string {
  const v = config[key];
  if (typeof v === "string" && v) return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`adapterConfig.${key} is required`);
}

// YouTube Data API v3 (official API). youtube.com/robots.txt disallows the public
// /feeds/videos.xml endpoint, so channel uploads are read through the API with a
// server-side key (YOUTUBE_API_KEY). One playlistItems call per check (1 quota unit).
// Videos are linked, never downloaded.
import type { MeetingBody } from "@/generated/prisma/client";
import { meetingDate } from "@/lib/meetings/dates";
import { SourceAccessError } from "../fetcher";
import type { DiscoveredItem, SourceAdapter } from "./types";
import { str } from "./types";

type PlaylistItem = {
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    resourceId?: { videoId?: string };
  };
  contentDetails?: { videoId?: string; videoPublishedAt?: string };
};
export type PlaylistResponse = { items?: PlaylistItem[] };

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** A channel's uploads playlist id: UC… becomes UU…. */
export function uploadsPlaylist(channelId: string): string {
  if (!/^UC[\w-]{22}$/.test(channelId)) throw new Error(`Not a YouTube channel id: ${channelId}`);
  return `UU${channelId.slice(2)}`;
}

export function parsePlaylist(res: PlaylistResponse, opts: { meetingBody?: MeetingBody; meetingPattern?: RegExp }): DiscoveredItem[] {
  return (res.items ?? []).flatMap((it) => {
    const id = it.contentDetails?.videoId ?? it.snippet?.resourceId?.videoId;
    const title = it.snippet?.title?.trim();
    if (!id || !title || title === "Private video" || title === "Deleted video") return [];
    const url = `https://www.youtube.com/watch?v=${id}`;
    const when = it.contentDetails?.videoPublishedAt ?? it.snippet?.publishedAt;
    const publishedAt = when && !Number.isNaN(Date.parse(when)) ? new Date(when) : undefined;
    const item: DiscoveredItem = {
      url,
      title,
      kind: "VIDEO",
      publishedAt,
      inline: { mimeType: "text/html", body: `<h1>${escapeHtml(title)}</h1>\n<pre>${escapeHtml(it.snippet?.description ?? "")}</pre>` },
    };
    if (opts.meetingBody && (!opts.meetingPattern || opts.meetingPattern.test(title))) {
      const day = meetingDate(title, publishedAt);
      if (day) item.meeting = { body: opts.meetingBody, date: day, title, videoUrl: url };
    }
    return [item];
  });
}

export const youtubeAdapter: SourceAdapter = {
  key: "youtube-api",
  description: "YouTube Data API v3: latest uploads of an official channel or meetings playlist (needs YOUTUBE_API_KEY).",
  async discover({ fetcher, config }) {
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) throw new SourceAccessError("FAILED", "YOUTUBE_API_KEY is not set, so this channel is not checked. Add a YouTube Data API key in Vercel environment variables.");
    // A city may name a meetings playlist instead of its whole channel (Kannapolis).
    const playlist = typeof config.playlistId === "string" && /^PL[\w-]{10,}$/.test(config.playlistId) ? config.playlistId : uploadsPlaylist(str(config, "channelId"));
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=25&playlistId=${playlist}&key=${encodeURIComponent(key)}`;
    let res;
    try {
      res = await fetcher.get(url, "application/json");
    } catch (err) {
      // Never let the key reach logs or the database.
      throw new SourceAccessError("FAILED", String((err as Error).message).replaceAll(key, "[key]"));
    }
    const body = JSON.parse(res.text()) as PlaylistResponse;
    return {
      items: parsePlaylist(body, {
        meetingBody: typeof config.meetingBody === "string" ? (config.meetingBody as MeetingBody) : undefined,
        meetingPattern: typeof config.meetingPattern === "string" ? new RegExp(config.meetingPattern, "i") : undefined,
      }),
      httpStatus: res.status,
    };
  },
};

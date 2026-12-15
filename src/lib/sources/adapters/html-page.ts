// A single page watched for content changes. The page's readable text (not its
// raw HTML) is hashed, so rotating tokens and timestamps do not count as change.
import type { DocumentKind } from "@/generated/prisma/client";
import { canonicalUrl } from "../canonical";
import type { SourceAdapter } from "./types";
import { str } from "./types";

export const htmlPageAdapter: SourceAdapter = {
  key: "html-page",
  description: "One page; a change in its readable text is a new version.",
  async discover({ fetcher, sourceUrl, config }) {
    const res = await fetcher.get(sourceUrl, "text/html");
    const html = res.text();
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, " ").trim() || sourceUrl;
    return {
      httpStatus: res.status,
      items: [{
        url: canonicalUrl(sourceUrl),
        title,
        kind: str(config, "kind", "WEB_PAGE") as DocumentKind,
        inline: { mimeType: "text/html", body: html },
      }],
    };
  },
};

// Pure parsing of official caption files (SubRip .srt, WebVTT .vtt, YouTube
// .sbv) into transcript segments. The words are the caption file's own; only
// timing cues are merged into readable chunks. Speakers are never assigned.
import type { Segment } from "./segments";

export const CAPTION_EXT = /\.(srt|vtt|sbv)$/i;

function seconds(ts: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(ts.trim());
  if (!m) return null;
  return (m[1] ? +m[1] * 3600 : 0) + +m[2] * 60 + +m[3] + (m[4] ? +m[4].padEnd(3, "0") / 1000 : 0);
}

/** Cues of an SRT, VTT or SBV file, in order. */
export function parseCaptions(text: string): Segment[] {
  const blocks = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const out: Segment[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim());
    const i = lines.findIndex((l) => /-->|^\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*,\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*$/.test(l));
    if (i < 0) continue;
    const [a, b] = lines[i].includes("-->") ? lines[i].split("-->") : lines[i].split(/\s*,\s*(?=\d{1,2}:\d{2}:\d{2})/);
    const start = seconds(a);
    const end = seconds((b ?? "").trim().split(/\s+/)[0]);
    const words = lines.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (start == null || end == null || !words) continue;
    // Rolling auto-captions repeat the previous line; keep each line once.
    const prev = out[out.length - 1];
    if (prev && prev.text === words) { prev.end = Math.max(prev.end, end); continue; }
    out.push({ start, end, text: words, speaker: null });
  }
  return out;
}

/** Merge cues into chunks of about `size` seconds for reading. */
export function mergeCues(cues: Segment[], size = 30): Segment[] {
  const out: Segment[] = [];
  for (const c of cues) {
    const last = out[out.length - 1];
    if (last && c.start - last.start < size) {
      last.end = Math.max(last.end, c.end);
      last.text = `${last.text} ${c.text}`;
    } else out.push({ ...c });
  }
  return out;
}

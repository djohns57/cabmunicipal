// Pure parsing of youtube-transcript.ai output (plain text: a metadata header,
// then the transcript, optionally with timestamps, and a continuation note when
// a long transcript comes in parts). Tested without I/O.
import { mergeCues } from "./captions";
import type { Segment } from "./segments";

const TS = /^\s*[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\.\d+)?[\])]?\s*[-–:]?\s+(.+)$/;

function seconds(ts: string): number {
  return ts.split(":").reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** The offset to request next, if the part ends with a continuation note. */
export function nextOffset(part: string): number | null {
  const tail = part.slice(-600);
  const m = /offset[^0-9\n]{0,40}(\d{2,})/i.exec(tail);
  return m ? Number(m[1]) : null;
}

/** The part without its continuation note (the last paragraph naming an offset). */
export function stripContinuation(part: string): string {
  const idx = part.slice(-600).search(/\n[^\n]*\boffset\b[^\n]*\d{2,}[^\n]*\s*$/i);
  return idx < 0 ? part : part.slice(0, part.length - 600 + Math.max(0, idx)).trimEnd();
}

/**
 * Timed segments when most transcript lines start with a timestamp (merged into
 * ~30 s passages); otherwise untimed paragraphs. Header lines before the first
 * timestamp (title, channel, duration) are dropped from timed output.
 */
export function parseServiceTranscript(text: string): { segments: Segment[]; timed: boolean } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const cues: Segment[] = [];
  for (const l of lines) {
    const m = TS.exec(l);
    if (m) cues.push({ start: seconds(m[1]), end: seconds(m[1]), text: m[2].trim(), speaker: null });
    else if (cues.length) cues[cues.length - 1].text += ` ${l}`;
  }
  if (cues.length >= 5 && cues.length >= lines.length * 0.5) {
    for (let i = 0; i < cues.length; i++) cues[i].end = cues[i + 1]?.start ?? cues[i].start + 5;
    return { segments: mergeCues(cues, 30), timed: true };
  }
  // Untimed: drop short "Key: value" metadata lines at the top, then paragraphs of ~1,500 characters.
  let i = 0;
  while (i < lines.length && i < 12 && /^[A-Z][\w ]{1,24}:\s.{0,200}$/.test(lines[i]) && lines[i].length < 220) i++;
  const body = lines.slice(i).join(" ");
  const segments: Segment[] = [];
  for (let p = 0; p < body.length; p += 1500) {
    let end = Math.min(body.length, p + 1500);
    const space = body.lastIndexOf(" ", end);
    if (end < body.length && space > p + 1000) end = space;
    segments.push({ start: 0, end: 0, text: body.slice(p, end).trim(), speaker: null });
    p = end - 1500;
  }
  return { segments: segments.filter((s) => s.text), timed: false };
}

/** The 11-character id of a YouTube watch / youtu.be URL. */
export function youtubeId(url: string): string | null {
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  return m ? m[1] : null;
}

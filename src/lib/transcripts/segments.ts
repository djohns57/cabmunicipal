// Pure helpers for transcript windows and segments (tested without I/O).
export const WINDOW_SEC = 1200; // 20 minutes of audio, ~4.8 MB at 32 kb/s mono

export type Segment = { start: number; end: number; text: string; speaker: null };

/** Window start offsets (seconds) covering a recording of `duration` seconds. */
export function windowStarts(duration: number, size = WINDOW_SEC): number[] {
  const out: number[] = [];
  for (let s = 0; s < duration; s += size) out.push(s);
  return out;
}

/** Parse "Duration: 01:12:07.24" from ffmpeg's stderr. */
export function parseFfmpegDuration(stderr: string): number | null {
  const m = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(stderr);
  if (!m) return null;
  return +m[1] * 3600 + +m[2] * 60 + +m[3];
}

type RawSegment = { text?: string; startSecond?: number; endSecond?: number };

/**
 * Shift a window's segments to recording time. Speakers are never assigned:
 * the model does not identify people, so the speaker stays null.
 */
export function toRecordingSegments(raw: RawSegment[], fallbackText: string, windowStart: number, windowLen: number): Segment[] {
  const segs = raw
    .filter((s) => (s.text ?? "").trim())
    .map((s) => ({
      start: round(windowStart + (s.startSecond ?? 0)),
      end: round(windowStart + Math.min(s.endSecond ?? windowLen, windowLen)),
      text: s.text!.trim(),
      speaker: null,
    }));
  if (segs.length) return segs;
  const text = fallbackText.trim();
  return text ? [{ start: windowStart, end: windowStart + windowLen, text, speaker: null }] : [];
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}

/** Merge a window's segments into the stored list, replacing any earlier copy of that window. */
export function mergeWindow(existing: Segment[], windowStart: number, windowLen: number, add: Segment[]): Segment[] {
  const kept = existing.filter((s) => s.start < windowStart || s.start >= windowStart + windowLen);
  return [...kept, ...add].sort((a, b) => a.start - b.start);
}

export function formatTimestamp(sec: number): string {
  const s = Math.floor(sec);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

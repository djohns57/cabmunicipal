// Pure parsing of a transcript file the owner made elsewhere (e.g. with Buzz or
// TurboScribe): caption formats keep their timestamps; plain text becomes
// untimed paragraphs. The words are stored exactly as imported.
import { CAPTION_EXT, mergeCues, parseCaptions } from "./captions";
import type { Segment } from "./segments";

export const IMPORT_EXT = /\.(srt|vtt|sbv|txt)$/i;
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

export function parseTranscriptFile(filename: string, text: string): { segments: Segment[]; timed: boolean } {
  if (CAPTION_EXT.test(filename)) {
    const cues = parseCaptions(text);
    if (cues.length) return { segments: mergeCues(cues), timed: true };
  }
  // Plain text (or a caption file without cues): paragraphs, no timestamps.
  const paras = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  return { segments: paras.map((p) => ({ start: 0, end: 0, text: p, speaker: null })), timed: false };
}

/** Recording URL recorded for an imported transcript: names the file, never a fetchable address. */
export function importRef(filename: string, hash: string) {
  return `import:${hash.slice(0, 16)}:${filename}`;
}

export function importFilename(recordingUrl: string): string | null {
  const m = /^import:[0-9a-f]{16}:(.+)$/.exec(recordingUrl);
  return m ? m[1] : null;
}

/** Estimated paid transcription cost in US dollars. */
export function transcriptionCost(billedSeconds: number, usdPerMinute = Number(process.env.TRANSCRIBE_USD_PER_MINUTE ?? 0.006)): number {
  return Math.round((billedSeconds / 60) * usdPerMinute * 100) / 100;
}

import { describe, expect, it } from "vitest";
import { formatTimestamp, mergeWindow, parseFfmpegDuration, toRecordingSegments, windowStarts } from "@/lib/transcripts/segments";

describe("transcript windows", () => {
  it("covers the whole recording in 20-minute windows", () => {
    expect(windowStarts(4327.24)).toEqual([0, 1200, 2400, 3600]);
    expect(windowStarts(1200)).toEqual([0]);
  });
  it("reads ffmpeg's duration line", () => {
    expect(parseFfmpegDuration("  Duration: 01:12:07.24, start: 0.000000, bitrate: 2816 kb/s")).toBeCloseTo(4327.24);
    expect(parseFfmpegDuration("no duration")).toBeNull();
  });
  it("shifts segments to recording time and never assigns speakers", () => {
    const segs = toRecordingSegments([{ text: " Call to order. ", startSecond: 3.21, endSecond: 6 }, { text: "  " }], "", 2400, 1200);
    expect(segs).toEqual([{ start: 2403.2, end: 2406, text: "Call to order.", speaker: null }]);
    expect(toRecordingSegments([], "Whole window text", 1200, 600)).toEqual([{ start: 1200, end: 1800, text: "Whole window text", speaker: null }]);
    expect(toRecordingSegments([], "", 0, 600)).toEqual([]);
  });
  it("replaces a retried window instead of duplicating it", () => {
    const a = [{ start: 10, end: 20, text: "a", speaker: null }, { start: 1210, end: 1220, text: "old", speaker: null }];
    const merged = mergeWindow(a, 1200, 1200, [{ start: 1205, end: 1215, text: "new", speaker: null }]);
    expect(merged.map((s) => s.text)).toEqual(["a", "new"]);
  });
  it("formats timestamps", () => {
    expect(formatTimestamp(4327.9)).toBe("01:12:07");
  });
});

describe("transcription eligibility", () => {
  it("allows county-hosted MP4 files only", async () => {
    const { isTranscribable } = await import("@/lib/transcripts/eligible");
    expect(isTranscribable("https://reflect-cabarrus.cablecast.tv/store-4/2277-boe/vod.mp4")).toBe(true);
    expect(isTranscribable("https://www.youtube.com/watch?v=abc")).toBe(false);
    expect(isTranscribable("http://reflect-cabarrus.cablecast.tv/x.mp4")).toBe(false);
    expect(isTranscribable(null)).toBe(false);
  });
});

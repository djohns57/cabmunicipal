import { describe, expect, it } from "vitest";
import { nextOffset, parseServiceTranscript, stripContinuation, youtubeId } from "@/lib/transcripts/yt-captions-parse";

describe("youtubeId", () => {
  it("reads watch and short links", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=sDkqVXOkk8A")).toBe("sDkqVXOkk8A");
    expect(youtubeId("https://youtu.be/sDkqVXOkk8A?t=5")).toBe("sDkqVXOkk8A");
    expect(youtubeId("https://example.com/x")).toBeNull();
  });
});

describe("parseServiceTranscript", () => {
  it("reads timestamped lines and drops the header", () => {
    const text = ["Title: Town Council Meeting", "Channel: Town of Harrisburg", "", ...Array.from({ length: 12 }, (_, i) => `[${Math.floor(i / 2)}:${String((i % 2) * 30).padStart(2, "0")}] line ${i}`)].join("\n");
    const r = parseServiceTranscript(text);
    expect(r.timed).toBe(true);
    expect(r.segments[0].text.startsWith("line 0")).toBe(true);
    expect(r.segments.some((s) => s.text.includes("Title"))).toBe(false);
  });
  it("falls back to untimed paragraphs", () => {
    const r = parseServiceTranscript("Title: Meeting\nDuration: 2:23:00\n\n" + "word ".repeat(1000));
    expect(r.timed).toBe(false);
    expect(r.segments.length).toBeGreaterThanOrEqual(3);
    expect(r.segments[0].text.startsWith("word")).toBe(true);
  });
});

describe("continuation", () => {
  it("finds and strips the offset note", () => {
    const part = "text ".repeat(50) + "\n\n[Transcript continues. Call again with offset 120000 to read more.]";
    expect(nextOffset(part)).toBe(120000);
    expect(stripContinuation(part)).not.toContain("offset");
    expect(nextOffset("no more")).toBeNull();
  });
});

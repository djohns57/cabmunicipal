import { describe, expect, it } from "vitest";
import { importFilename, importRef, parseTranscriptFile, transcriptionCost } from "@/lib/transcripts/import";
import { shareLinks } from "@/lib/transcripts/share-links";
import { snippet } from "@/lib/search/snippet";

describe("parseTranscriptFile", () => {
  it("reads SRT with timestamps", () => {
    const r = parseTranscriptFile("council.srt", "1\n00:00:01,000 --> 00:00:04,000\nCall to order.\n\n2\n00:00:05,000 --> 00:00:08,000\nRoll call.\n");
    expect(r.timed).toBe(true);
    expect(r.segments.map((s) => s.text).join(" ")).toContain("Call to order.");
    expect(r.segments[0].start).toBe(1);
  });
  it("reads plain text as untimed paragraphs", () => {
    const r = parseTranscriptFile("notes.txt", "First paragraph.\n\nSecond paragraph.");
    expect(r.timed).toBe(false);
    expect(r.segments).toHaveLength(2);
    expect(r.segments.every((s) => s.start === 0)).toBe(true);
  });
});

describe("importRef", () => {
  it("round-trips the filename", () => {
    const ref = importRef("Dec 8 council.vtt", "a".repeat(64));
    expect(ref.startsWith("import:aaaaaaaaaaaaaaaa:")).toBe(true);
    expect(importFilename(ref)).toBe("Dec 8 council.vtt");
  });
});

describe("transcriptionCost", () => {
  it("bills about $0.36 per hour", () => {
    expect(transcriptionCost(3600)).toBeCloseTo(0.36, 2);
    expect(transcriptionCost(0)).toBe(0);
  });
});

describe("shareLinks", () => {
  it("finds file-sharing links only, once each", () => {
    const text = "Recording: https://drive.google.com/file/d/abc/view?usp=sharing and https://1drv.ms/v/s!xyz. Also https://www.harrisburgnc.gov/news and https://drive.google.com/file/d/abc/view?usp=sharing";
    expect(shareLinks(text)).toEqual(["https://drive.google.com/file/d/abc/view?usp=sharing", "https://1drv.ms/v/s!xyz"]);
  });
});

describe("snippet", () => {
  it("centers on the match", () => {
    const s = snippet("x ".repeat(300) + "rezoning request" + " y".repeat(300), "Rezoning", 60);
    expect(s).toContain("rezoning request");
    expect(s.startsWith("…")).toBe(true);
  });
});

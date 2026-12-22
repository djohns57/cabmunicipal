import { describe, expect, it } from "vitest";
import { mergeCues, parseCaptions } from "@/lib/transcripts/captions";
import { captionAttachments } from "@/lib/sources/adapters/gmail-notices";

describe("caption files", () => {
  it("parses SRT", () => {
    const srt = "1\r\n00:00:01,000 --> 00:00:03,500\r\nCall to order.\r\n\r\n2\r\n00:01:02,250 --> 00:01:04,000\r\nRoll call.\r\n";
    expect(parseCaptions(srt)).toEqual([
      { start: 1, end: 3.5, text: "Call to order.", speaker: null },
      { start: 62.25, end: 64, text: "Roll call.", speaker: null },
    ]);
  });
  it("parses VTT with tags and skips repeated rolling lines", () => {
    const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000 align:start\n<c>Good evening</c>\n\n00:00:02.000 --> 00:00:03.000\nGood evening\n\n01:00:00.000 --> 01:00:01.000\nAdjourned.";
    const cues = parseCaptions(vtt);
    expect(cues.map((c) => c.text)).toEqual(["Good evening", "Adjourned."]);
    expect(cues[0].end).toBe(3);
    expect(cues[1].start).toBe(3600);
  });
  it("parses SBV", () => {
    expect(parseCaptions("0:00:05.000,0:00:07.000\nPledge of allegiance.\n")[0]).toMatchObject({ start: 5, end: 7, text: "Pledge of allegiance." });
  });
  it("merges cues into readable chunks", () => {
    const m = mergeCues([{ start: 0, end: 2, text: "a", speaker: null }, { start: 10, end: 12, text: "b", speaker: null }, { start: 40, end: 41, text: "c", speaker: null }]);
    expect(m.map((x) => x.text)).toEqual(["a b", "c"]);
  });
  it("finds caption attachments in a message", () => {
    const parts = captionAttachments({ parts: [{ filename: "", mimeType: "text/plain" }, { filename: "Council 12-14-2026.srt", body: { attachmentId: "x" } }, { filename: "agenda.pdf", body: { attachmentId: "y" } }] });
    expect(parts.map((p) => p.filename)).toEqual(["Council 12-14-2026.srt"]);
  });
});

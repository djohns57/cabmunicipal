import { describe, expect, it } from "vitest";
import { compareWithMinutes, transcriptForPrompt, validateMotions } from "@/lib/transcripts/motions-schema";
import type { Segment } from "@/lib/transcripts/segments";

const seg = (start: number, text: string): Segment => ({ start, end: start + 30, text, speaker: null });
// Passages from the Nov 9, 2026 Harrisburg Town Council auto-captions.
const segments: Segment[] = [
  seg(1255, "Any questions for Casey? Next up we have our public comments."),
  seg(1287, "consent agenda as presented? Motion. Is there a second? Is there a second? Second. All in favor? Motion is carried. [music] Thank you."),
  seg(6618, "need to do a motion. Okay. Is there a motion to continue the public hearing for the Blackwelder Two Subdivision to the December 14, [music] 2026 Town Council Meeting."),
  seg(6650, "2026 Town Council Meeting. All right. All right. Second. All in favor? All in favor? Aye. Motion is carried. Thank you so much."),
  seg(8606, "further business, is there a motion to adjourn? So moved. Is there a second? Second. All in favor? Motion is carried."),
];

describe("validateMotions", () => {
  it("keeps quoted motions, timestamps them from the transcript and checks the result nearby", () => {
    const out = validateMotions(
      [
        { motionText: "Is there a motion to continue the public hearing for the Blackwelder Two Subdivision to the December 14, 2026 Town Council Meeting.", resultText: "Motion is carried", result: "CARRIED", voteText: "All in favor? All in favor? Aye.", agendaItem: 2 },
        { motionText: "is there a motion to adjourn? So moved.", resultText: "Motion is carried.", result: "CARRIED", voteText: null, agendaItem: 9 },
        { motionText: "Motion to approve the budget amendment for the new fire station", resultText: "Motion is carried", result: "CARRIED", voteText: null, agendaItem: null },
      ],
      segments,
      3,
    );
    expect(out).toHaveLength(2); // the invented motion is dropped
    expect(out[0].startSec).toBe(6618);
    expect(out[0].result).toBe("CARRIED");
    expect(out[0].agendaIndex).toBe(1);
    expect(out[1].startSec).toBe(8606);
    expect(out[1].agendaIndex).toBeNull(); // out-of-range agenda number
  });

  it("downgrades a result that is not heard near the motion", () => {
    const out = validateMotions([{ motionText: "Any questions for Casey? Next up we have our public comments.", resultText: "Motion failed", result: "FAILED", voteText: null, agendaItem: null }], segments, 0);
    expect(out[0].result).toBe("NOT_HEARD");
    expect(out[0].resultText).toBeNull();
  });
});

describe("transcriptForPrompt", () => {
  it("prefixes seconds", () => {
    expect(transcriptForPrompt(segments.slice(0, 1))).toBe("[1255] Any questions for Casey? Next up we have our public comments.");
  });
});

describe("compareWithMinutes", () => {
  it("compares the recording with the adopted minutes", () => {
    expect(compareWithMinutes("CARRIED", "APPROVED")).toBe("matches");
    expect(compareWithMinutes("FAILED", "APPROVED")).toBe("differs");
    expect(compareWithMinutes("CARRIED", "PENDING")).toBe("no-minutes");
    expect(compareWithMinutes("NOT_HEARD", "APPROVED")).toBe("unclear");
    expect(compareWithMinutes("CARRIED", "DEFERRED")).toBe("unclear");
  });
});

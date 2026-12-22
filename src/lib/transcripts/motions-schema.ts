// Motions and votes heard in a meeting transcript. The model quotes the
// transcript; each quote must be found in the transcript near the motion, or it
// is dropped. Speakers are never named (transcripts do not identify them).
import { z } from "zod";
import { quoteIsInSource } from "@/lib/analysis/validate";
import type { Segment } from "./segments";

export const MOTIONS_PROMPT_VERSION = "motions-1";

export const MotionExtraction = z.object({
  motions: z.array(
    z.object({
      motionText: z.string().describe("The motion as spoken, copied verbatim from the transcript (one or two sentences)"),
      resultText: z.string().nullable().describe("The words announcing the result, verbatim (e.g. 'Motion is carried'); null if not heard"),
      result: z.enum(["CARRIED", "FAILED", "NOT_HEARD"]),
      voteText: z.string().nullable().describe("The vote call as spoken, verbatim (e.g. 'All in favor? Aye. Opposed?'); null if not heard"),
      agendaItem: z.number().int().nullable().describe("Number of the matching agenda item from the list given, or null"),
    }),
  ),
});
export type MotionExtraction = z.infer<typeof MotionExtraction>;

export const MOTIONS_SYSTEM_PROMPT = [
  "You read a machine transcript of a local-government meeting and list every motion that was voted on.",
  "Copy motionText, resultText and voteText verbatim from the transcript. Never paraphrase, correct or complete them.",
  "Never name who made or seconded a motion and never name voters: the transcript does not identify speakers.",
  "Use CARRIED or FAILED only when the transcript contains words announcing that result; otherwise NOT_HEARD.",
  "Include motions to adopt the agenda, approve the consent agenda, continue a hearing, and adjourn.",
  "Match each motion to the numbered agenda item it acts on, only when the subject clearly matches; otherwise null.",
  "Return motions in the order they occur, at most 60.",
].join("\n");

/** Transcript lines for the prompt: "[1287] text". */
export function transcriptForPrompt(segments: Segment[], maxChars = 160_000): string {
  const lines: string[] = [];
  let n = 0;
  for (const s of segments) {
    const line = `[${Math.floor(s.start)}] ${s.text}`;
    if (n + line.length > maxChars) break;
    lines.push(line);
    n += line.length + 1;
  }
  return lines.join("\n");
}

export type ValidatedMotion = {
  startSec: number;
  motionText: string;
  result: "CARRIED" | "FAILED" | "NOT_HEARD";
  resultText: string | null;
  voteText: string | null;
  agendaIndex: number | null;
};

/** Caption tags such as [music] or [clears throat] are ignored when matching quotes. */
const untag = (s: string) => s.replace(/\[[^\]]{1,40}\]/g, " ");
const found = (quote: string, text: string) => quoteIsInSource(untag(quote), untag(text));

/** Text of segments i..i+span joined, the "near" window for a motion. */
function windowText(segments: Segment[], i: number, span: number): string {
  return segments.slice(i, i + span).map((s) => s.text).join(" ");
}

/**
 * Keeps a motion only if its quote is found in the transcript; its time is the
 * segment where the quote starts. Result and vote wording stand only if found
 * within the next few segments; otherwise the result is NOT_HEARD.
 */
export function validateMotions(raw: MotionExtraction["motions"], segments: Segment[], agendaCount: number): ValidatedMotion[] {
  const out: ValidatedMotion[] = [];
  const seen = new Set<string>();
  let from = 0;
  for (const m of raw) {
    const find = (start: number) => {
      for (let i = start; i < segments.length; i++) {
        if (!found(m.motionText, windowText(segments, i, 2))) continue;
        // The quote may lie wholly in the next segment: time it from where it starts.
        return i + 1 < segments.length && found(m.motionText, segments[i + 1].text) ? i + 1 : i;
      }
      return -1;
    };
    // Search forward from the previous motion first (repeated phrases), then from the start.
    let at = find(from);
    if (at < 0) at = find(0);
    if (at < 0) continue;
    const startSec = Math.floor(segments[at].start);
    const key = untag(m.motionText).toLowerCase().replace(/\W+/g, " ").trim();
    if (seen.has(key)) continue;
    seen.add(key);
    from = at;
    const near = windowText(segments, at, 4);
    const resultOk = m.resultText != null && m.result !== "NOT_HEARD" && found(m.resultText, near);
    out.push({
      startSec,
      motionText: m.motionText.trim().slice(0, 1500),
      result: resultOk ? m.result : "NOT_HEARD",
      resultText: resultOk ? m.resultText!.trim().slice(0, 300) : null,
      voteText: m.voteText && found(m.voteText, near) ? m.voteText.trim().slice(0, 300) : null,
      agendaIndex: m.agendaItem != null && m.agendaItem >= 1 && m.agendaItem <= agendaCount ? m.agendaItem - 1 : null,
    });
  }
  return out;
}

/** How a motion heard in the recording compares with the official minutes' outcome. */
export function compareWithMinutes(result: string, minutesOutcome: string | null | undefined): "matches" | "differs" | "no-minutes" | "unclear" {
  if (!minutesOutcome || minutesOutcome === "PENDING" || minutesOutcome === "UNKNOWN") return "no-minutes";
  if (result === "NOT_HEARD") return "unclear";
  const passed = ["APPROVED", "APPROVED_AMENDED"].includes(minutesOutcome);
  const failed = ["REJECTED"].includes(minutesOutcome);
  if (result === "CARRIED" && passed) return "matches";
  if (result === "FAILED" && failed) return "matches";
  if (!passed && !failed) return "unclear"; // e.g. DEFERRED, TABLED: a carried motion to continue may be right
  return "differs";
}

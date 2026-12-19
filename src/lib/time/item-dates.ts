import { formatEastern } from "./eastern";

/**
 * The dates shown with an intelligence item, in one consistent format:
 * the meeting date when the source is a meeting record, then the date the
 * source published it (or, when the source gives none, the date the monitor
 * first found it). All dates are Eastern calendar dates from source records,
 * never from AI analysis.
 */
export function itemDates(d: { meetingAt?: Date | null; publishedAt?: Date | null; foundAt?: Date | null }): string {
  const day = (x: Date) => formatEastern(x, { timeStyle: undefined, dateStyle: "medium" });
  const parts: string[] = [];
  if (d.meetingAt) parts.push(`Meeting ${day(d.meetingAt)}`);
  if (d.publishedAt) parts.push(`Published ${day(d.publishedAt)}`);
  else if (d.foundAt) parts.push(`Found ${day(d.foundAt)}`);
  return parts.join(" · ");
}

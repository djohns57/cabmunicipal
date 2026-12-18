import { describe, expect, it } from "vitest";
import { meetingFromNotice, type MeetingRule } from "@/lib/sources/adapters/gmail-notices";

const rules: MeetingRule[] = [{ pattern: "Meeting of the Board of (County )?Commissioners", body: "COUNTY_COMMISSION", label: "Board of Commissioners" }];

describe("meetingFromNotice", () => {
  it("links a Board Meetings update email to its meeting", () => {
    const html = "<h2>December 21, 2026 Regular Meeting</h2><p>December 21, 2026 Meeting of the Board of County Commissioners</p><p>Time 06:00 PM</p>";
    expect(meetingFromNotice("Board Meetings updates", html, rules, new Date("2026-12-18T15:00:00Z")))
      .toEqual({ body: "COUNTY_COMMISSION", date: "2026-12-21", title: "Board of Commissioners Regular Meeting" });
  });
  it("does not link text without the phrase", () => {
    expect(meetingFromNotice("CabCo UPDATE", "<p>Holiday hours December 24, 2026</p>", rules)).toBeUndefined();
  });
});

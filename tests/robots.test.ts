import { describe, expect, it } from "vitest";
import { isAllowed, parseRobots } from "@/lib/sources/robots";

const TXT = `
User-agent: *
Disallow: /admin
Disallow: /*.aspx$
Allow: /RSSFeed.aspx

User-agent: BadBot
Disallow: /

User-agent: CabarrusMunicipalIntelligence
Disallow: /private
`;

describe("robots.txt", () => {
  it("uses the * group when no group names us", () => {
    const r = parseRobots(TXT, "SomeOtherBot");
    expect(isAllowed(r, "/admin/x")).toBe(false);
    expect(isAllowed(r, "/Public-Notices")).toBe(true);
    expect(isAllowed(r, "/Default.aspx")).toBe(false);
    expect(isAllowed(r, "/RSSFeed.aspx")).toBe(true); // longer Allow wins
    expect(isAllowed(r, "/RSSFeed.aspx?ModID=1")).toBe(true);
  });
  it("prefers the group for our product token", () => {
    const r = parseRobots(TXT, "CabarrusMunicipalIntelligence");
    expect(isAllowed(r, "/admin")).toBe(true);
    expect(isAllowed(r, "/private/a")).toBe(false);
  });
  it("treats an empty file as allow-all", () => {
    expect(isAllowed(parseRobots("", "x"), "/anything")).toBe(true);
  });
});

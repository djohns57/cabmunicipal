import { describe, expect, it } from "vitest";
import { decodeBody, fromAddress, messageBody, verifySender } from "@/lib/sources/email-verify";

const rules = [{ domain: "harrisburgnc.gov" }, { domain: "civicplus.com", requireText: "Harrisburg" }];
const pass = (d: string) => [`mx.google.com; dkim=pass header.i=@${d} header.s=s1; spf=pass smtp.mailfrom=${d}; dmarc=pass (p=QUARANTINE) header.from=${d}`];

describe("official email sender verification", () => {
  it("parses From addresses", () => {
    expect(fromAddress('"Harrisburg, NC" <Listserv@CivicPlus.com>')).toBe("listserv@civicplus.com");
    expect(fromAddress("clerk@harrisburgnc.gov")).toBe("clerk@harrisburgnc.gov");
  });
  it("accepts authenticated mail from the town", () => {
    expect(verifySender("Town Clerk <clerk@harrisburgnc.gov>", pass("harrisburgnc.gov"), rules, "Agenda")).toEqual({ ok: true, domain: "harrisburgnc.gov" });
  });
  it("rejects spoofed, unauthenticated or other-town mail", () => {
    expect(verifySender("clerk@harrisburgnc.gov", ["mx.google.com; dkim=fail; spf=softfail; dmarc=fail header.from=harrisburgnc.gov"], rules, "x").ok).toBe(false);
    expect(verifySender("clerk@harrisburgnc.gov", ["evil.example; dkim=pass header.i=@harrisburgnc.gov"], rules, "x").ok).toBe(false);
    expect(verifySender("someone@gmail.com", pass("gmail.com"), rules, "Harrisburg").ok).toBe(false);
    expect(verifySender("listserv@civicplus.com", pass("civicplus.com"), rules, "Concord, NC agenda").ok).toBe(false);
    expect(verifySender("listserv@civicplus.com", pass("civicplus.com"), rules, "Harrisburg, NC: Agenda posted").ok).toBe(true);
  });
  it("reads HTML, else plain text, from Gmail payloads", () => {
    const b64 = (s: string) => Buffer.from(s).toString("base64url");
    expect(decodeBody(b64("héllo"))).toBe("héllo");
    expect(messageBody({ mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("a<b") } }] })?.html).toBe("<pre>a&lt;b</pre>");
    expect(messageBody({ parts: [{ mimeType: "text/html", body: { data: b64("<p>x</p>") } }] })?.html).toBe("<p>x</p>");
  });
});

describe("subscription housekeeping", () => {
  it("skips sign-up confirmations and welcome mail but keeps real notices", async () => {
    const { isSubscriptionHousekeeping: h } = await import("@/lib/sources/email-verify");
    expect(h("You are now subscribed to receive notifications from NC-Harrisburg.")).toBe(true);
    expect(h("Confirm your email")).toBe(true);
    expect(h("Welcome to CabCo UPDATE")).toBe(true);
    expect(h("Your response is necessary to complete your subscription")).toBe(true);
    expect(h("Your Everbridge Community Verification Code")).toBe(true);
    expect(h("Town Council Agenda - December 22, 2026")).toBe(false);
    expect(h("Boil water advisory lifted for Harrisburg Road")).toBe(false);
    expect(h("Public hearing notice: rezoning request")).toBe(false);
  });
});

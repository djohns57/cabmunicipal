import { describe, expect, it } from "vitest";
import { seal, unseal } from "@/lib/crypto/seal";
import { buildMime } from "@/lib/google/mime";
import { oauthOrigin, PRODUCTION_OAUTH_ORIGIN } from "@/lib/google/origin";

const SECRET = "x".repeat(40);

describe("token sealing", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = seal("1//refresh-token", SECRET);
    expect(a).not.toContain("refresh");
    expect(seal("1//refresh-token", SECRET)).not.toBe(a);
    expect(unseal(a, SECRET)).toBe("1//refresh-token");
  });
  it("fails on tampering or a different key", () => {
    const a = seal("t", SECRET);
    expect(() => unseal(a, "y".repeat(40))).toThrow();
    expect(() => unseal(a.slice(0, -2) + "AA", SECRET)).toThrow();
  });
});

describe("MIME builder", () => {
  it("builds multipart/alternative with encoded non-ASCII subject", () => {
    const m = buildMime({ from: "A <a@x.com>", to: "b@x.com", subject: "Briefing — Dec 16", text: "hi", html: "<p>hi</p>", messageId: "briefing:2026-12-16" });
    expect(m).toContain("Subject: =?UTF-8?B?");
    expect(m).toContain('Content-Type: multipart/alternative; boundary="b_briefing20261216"');
    expect(m).toContain(Buffer.from("<p>hi</p>").toString("base64"));
    expect(m.endsWith("--b_briefing20261216--\r\n")).toBe(true);
  });
});

describe("grant expiry after publishing", () => {
  it("expires Testing-era grants after 7 days and not published-era grants", async () => {
    const { grantExpiry } = await import("@/lib/google/grant");
    const before = new Date("2026-12-16T01:55:45Z");
    expect(grantExpiry({ grantedAt: before })?.toISOString()).toBe("2026-12-23T01:55:45.000Z");
    expect(grantExpiry({ grantedAt: new Date("2026-12-16T02:20:00Z") })).toBeNull();
  });
});

describe("OAuth redirect origin", () => {
  it("pins production to the registered hostname whatever host the user is on", () => {
    expect(oauthOrigin("https://cabmunicipal.vercel.app", { VERCEL_ENV: "production" })).toBe(PRODUCTION_OAUTH_ORIGIN);
    expect(oauthOrigin(PRODUCTION_OAUTH_ORIGIN, { VERCEL_ENV: "production" })).toBe(PRODUCTION_OAUTH_ORIGIN);
  });
  it("uses the request host outside production and honours an explicit override", () => {
    expect(oauthOrigin("http://localhost:3000", {})).toBe("http://localhost:3000");
    expect(oauthOrigin("https://x.vercel.app", { VERCEL_ENV: "production", GOOGLE_REDIRECT_ORIGIN: "https://example.org/" })).toBe("https://example.org");
  });
});

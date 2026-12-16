import { describe, expect, it } from "vitest";
import { seal, unseal } from "@/lib/crypto/seal";
import { buildMime } from "@/lib/google/mime";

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

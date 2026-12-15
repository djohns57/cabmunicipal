import { describe, expect, it } from "vitest";
import { SESSION_TTL_SECONDS, signSession, verifySession } from "@/lib/auth/token";

const SECRET = "x".repeat(48);
const claims = { sub: "user_1", email: "owner@example.com" };

describe("session tokens", () => {
  it("round-trips valid claims", async () => {
    const token = await signSession(claims, SECRET);
    expect(await verifySession(token, SECRET)).toEqual(claims);
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signSession(claims, "y".repeat(48));
    expect(await verifySession(token, SECRET)).toBeNull();
  });

  it("rejects a tampered token", async () => {
    const token = await signSession(claims, SECRET);
    const [h, , s] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "attacker", email: "a@b.c", iss: "cabmunicipal" })).toString("base64url");
    expect(await verifySession(`${h}.${forged}.${s}`, SECRET)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const issued = new Date(Date.now() - (SESSION_TTL_SECONDS + 60) * 1000);
    const token = await signSession(claims, SECRET, issued);
    expect(await verifySession(token, SECRET)).toBeNull();
  });

  it("refuses to sign with a short secret", async () => {
    await expect(signSession(claims, "short")).rejects.toThrow(/SESSION_SECRET/);
  });

  it("treats a missing cookie as signed out", async () => {
    expect(await verifySession(undefined, SECRET)).toBeNull();
  });
});

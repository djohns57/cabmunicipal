import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "@/lib/auth/cron";

const req = (auth?: string) => new Request("https://x/api/cron/monitor", { headers: auth ? { authorization: auth } : {} });

describe("cron authorization", () => {
  it("accepts the exact bearer secret", () => {
    expect(isAuthorizedCron(req("Bearer s3cret"), "s3cret")).toBe(true);
  });
  it("rejects a wrong or missing secret", () => {
    expect(isAuthorizedCron(req("Bearer nope"), "s3cret")).toBe(false);
    expect(isAuthorizedCron(req(), "s3cret")).toBe(false);
  });
  it("rejects everything when no secret is configured", () => {
    expect(isAuthorizedCron(req("Bearer "), undefined)).toBe(false);
  });
});

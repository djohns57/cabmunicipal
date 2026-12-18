import { describe, expect, it } from "vitest";
import { isModelRefusal } from "@/lib/meetings/ocr-guard";

describe("isModelRefusal", () => {
  it("catches refusals seen in production", () => {
    expect(isModelRefusal("Sorry \u2014 I can\u2019t transcribe images in a way that reveals the names of real people.")).toBe(true);
    expect(isModelRefusal("I'm sorry, but I cannot assist with that request.")).toBe(true);
  });
  it("keeps real minutes", () => {
    expect(isModelRefusal("May 1, 2026 (Special Meeting) Page 6279\n\nThe Board of Commissioners for the County of Cabarrus met")).toBe(false);
  });
});

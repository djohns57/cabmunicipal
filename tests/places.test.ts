import { describe, expect, it } from "vitest";
import { PLACES, itemWhere, resolvePlace } from "@/lib/places";

const live = PLACES.slice(0, 3);
describe("place filter", () => {
  it("prefers the URL, then the remembered place; all or unknown means no filter", () => {
    expect(resolvePlace("concord", "harrisburg", live)?.slug).toBe("concord");
    expect(resolvePlace(undefined, "harrisburg", live)?.slug).toBe("harrisburg");
    expect(resolvePlace("all", "harrisburg", live)).toBeNull();
    expect(resolvePlace("kannapolis", undefined, live)).toBeNull(); // not live yet
  });
  it("matches items by area tag or by publisher", () => {
    expect(itemWhere(null)).toEqual({});
    expect(JSON.stringify(itemWhere(live[2]))).toContain("city-of-concord");
    expect(PLACES[0].slug).toBe("harrisburg");
  });
});

import { describe, expect, it } from "vitest";
import { latestDate } from "./updated-badge";

describe("latestDate", () => {
  it("returns the newest date and skips empty or invalid values", () => {
    const result = latestDate(["2026-11-02T10:00:00Z", null, "not a date", "2026-12-14T08:30:00Z", undefined]);
    expect(result?.toISOString()).toBe("2026-12-14T08:30:00.000Z");
  });

  it("returns null when no usable date exists, so no date is shown", () => {
    expect(latestDate([null, undefined, ""])).toBeNull();
    expect(latestDate()).toBeNull();
  });
});

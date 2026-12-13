import { describe, expect, it } from "vitest";

import { hasTripStopHardAmbiguity } from "./tripStopAmbiguities";

describe("hasTripStopHardAmbiguity", () => {
  it("treats neighborhood and locality as soft", () => {
    expect(hasTripStopHardAmbiguity(["neighborhood"])).toBe(false);
    expect(hasTripStopHardAmbiguity(["locality"])).toBe(false);
    expect(hasTripStopHardAmbiguity(["neighborhood", "locality"])).toBe(false);
  });

  it("treats state, postalCode and municipality as hard", () => {
    expect(hasTripStopHardAmbiguity(["state"])).toBe(true);
    expect(hasTripStopHardAmbiguity(["postalCode"])).toBe(true);
    expect(hasTripStopHardAmbiguity(["municipality"])).toBe(true);
    expect(hasTripStopHardAmbiguity(["neighborhood", "municipality"])).toBe(
      true,
    );
  });

  it("handles empty / nullish", () => {
    expect(hasTripStopHardAmbiguity(undefined)).toBe(false);
    expect(hasTripStopHardAmbiguity(null)).toBe(false);
    expect(hasTripStopHardAmbiguity([])).toBe(false);
  });
});

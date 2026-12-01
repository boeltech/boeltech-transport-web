import { describe, expect, it } from "vitest";
import { formatNextCutLabel } from "./formatNextCutLabel";

describe("formatNextCutLabel", () => {
  it("formats a civil CDMX date", () => {
    expect(formatNextCutLabel("2026-11-19")).toBe("jue 19 nov");
  });

  it("returns null for empty or invalid", () => {
    expect(formatNextCutLabel(null)).toBeNull();
    expect(formatNextCutLabel("")).toBeNull();
    expect(formatNextCutLabel("nope")).toBeNull();
  });
});

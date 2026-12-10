import { describe, expect, it } from "vitest";
import { chipToOperatorsQuery } from "./operatorListFilter";

describe("chipToOperatorsQuery", () => {
  it("mapea chips C4 a attention/status", () => {
    expect(chipToOperatorsQuery("all")).toEqual({ attention: "all" });
    expect(chipToOperatorsQuery("needs_attention")).toEqual({
      attention: "needs_attention",
    });
    expect(chipToOperatorsQuery("no_template")).toEqual({
      attention: "all",
      status: "no_template",
    });
    expect(chipToOperatorsQuery("scheduled")).toEqual({
      attention: "all",
      status: "scheduled",
    });
  });
});

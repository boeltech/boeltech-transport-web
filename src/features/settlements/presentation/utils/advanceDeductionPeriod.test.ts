import { describe, expect, it } from "vitest";
import {
  formatAdvanceDeductionCutLabel,
  formatAdvancePeriodSpan,
  periodFromNextDeduction,
} from "./advanceDeductionPeriod";

describe("advanceDeductionPeriod (TEC-B F7 / TB7-P3-2)", () => {
  it("formatea Corte por fechas (no número de semana)", () => {
    expect(formatAdvanceDeductionCutLabel("2026-11-30", "2026-12-06")).toBe(
      "Corte 30 nov – 6 dic",
    );
    expect(formatAdvancePeriodSpan("2026-11-30", "2026-12-06")).toBe(
      "30 nov – 6 dic",
    );
  });

  it("periodFromNextDeduction mapea start/end o null (sin inventar)", () => {
    expect(
      periodFromNextDeduction({ start: "2026-11-30", end: "2026-12-06" }),
    ).toEqual({ periodStart: "2026-11-30", periodEnd: "2026-12-06" });
    expect(periodFromNextDeduction(null)).toBeNull();
    expect(periodFromNextDeduction(undefined)).toBeNull();
    expect(periodFromNextDeduction({ start: "  ", end: "2026-12-06" })).toBeNull();
  });
});

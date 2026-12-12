import { describe, expect, it } from "vitest";
import {
  fallbackAdvanceDeductionPeriod,
  formatAdvanceDeductionCutLabel,
  formatAdvancePeriodSpan,
  resolveAdvanceDeductionPeriod,
} from "./advanceDeductionPeriod";

describe("advanceDeductionPeriod (TEC-B F7)", () => {
  it("formatea Corte por fechas (no número de semana)", () => {
    expect(formatAdvanceDeductionCutLabel("2026-11-30", "2026-12-06")).toBe(
      "Corte 30 nov – 6 dic",
    );
    expect(formatAdvancePeriodSpan("2026-11-30", "2026-12-06")).toBe(
      "30 nov – 6 dic",
    );
  });

  it("usa periodo del backlog del operador", () => {
    const resolved = resolveAdvanceDeductionPeriod(
      "emp-1",
      [
        {
          employeeId: "emp-1",
          periodStart: "2026-11-30",
          periodEnd: "2026-12-06",
        },
      ],
      { periodStart: "2026-01-01", periodEnd: "2026-01-07" },
    );
    expect(resolved).toEqual({
      periodStart: "2026-11-30",
      periodEnd: "2026-12-06",
    });
  });

  it("cae al fallback semanal si el operador no está en backlog", () => {
    const fallback = fallbackAdvanceDeductionPeriod("2026-12-03");
    const resolved = resolveAdvanceDeductionPeriod("emp-missing", [], fallback);
    expect(resolved).toEqual(fallback);
    expect(resolved.periodStart).toBe("2026-11-30");
    expect(resolved.periodEnd).toBe("2026-12-06");
  });
});

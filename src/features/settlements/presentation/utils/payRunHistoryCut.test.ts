import { describe, expect, it } from "vitest";
import type { PayRunHistoryRow } from "../../domain/payRun";
import { formatPayRunHistoryCut } from "./payRunHistoryCut";

const base: PayRunHistoryRow = {
  salaryPeriod: "weekly",
  payDate: "2026-11-30",
  periodStart: "2026-11-23",
  periodEnd: "2026-11-29",
  operatorsCount: 34,
  settlementsCount: 34,
  totalNet: 402915,
  paidTotal: 402915,
  paidOn: "2026-11-30",
  daysLate: 0,
  state: "paid",
};

describe("formatPayRunHistoryCut", () => {
  it("TB4-P3-2: ritmo · formatPeriodShort con ancla del corte", () => {
    expect(formatPayRunHistoryCut(base)).toBe("Semanal · 23 – 29 nov");
    expect(
      formatPayRunHistoryCut({
        ...base,
        salaryPeriod: "biweekly",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-15",
      }),
    ).toBe("Quincenal · 1 – 15 dic");
  });
});

import { describe, expect, it } from "vitest";
import type { PayRunHistoryRow } from "../../domain/payRun";
import { formatPayRunHistoryCut } from "./payRunHistoryCut";

const base: PayRunHistoryRow = {
  salaryPeriod: "weekly",
  payDate: "2026-11-30",
  operatorsCount: 34,
  settlementsCount: 34,
  totalNet: 402915,
  paidTotal: 402915,
  paidOn: "2026-11-30",
  daysLate: 0,
  state: "paid",
};

describe("formatPayRunHistoryCut", () => {
  it("sin periodo API → solo ritmo", () => {
    expect(formatPayRunHistoryCut(base)).toBe("Semanal");
    expect(
      formatPayRunHistoryCut({ ...base, salaryPeriod: "biweekly" }),
    ).toBe("Quincenal");
  });

  it("con periodStart/End → ritmo · formatPeriodShort", () => {
    expect(
      formatPayRunHistoryCut({
        ...base,
        periodStart: "2026-11-23",
        periodEnd: "2026-11-29",
      }),
    ).toBe("Semanal · 23 – 29 nov");
  });
});

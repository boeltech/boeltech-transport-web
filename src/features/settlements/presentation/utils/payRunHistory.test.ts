import { describe, expect, it } from "vitest";
import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunHistoryResult } from "./payRunHistory";

const base: PayRunHistoryRow = {
  salaryPeriod: "weekly",
  payDate: "2026-11-20",
  periodStart: "2026-11-13",
  periodEnd: "2026-11-19",
  operatorsCount: 2,
  settlementsCount: 3,
  totalNet: 8500,
  paidTotal: 8500,
  paidOn: "2026-11-20",
  daysLate: 0,
  state: "paid",
};

describe("payRunHistoryResult (CA-7)", () => {
  it("pagado el día de pago → A tiempo", () => {
    expect(payRunHistoryResult(base)).toEqual({ label: "A tiempo", tone: "success" });
  });

  it("pagado después → N días tarde en ámbar", () => {
    expect(payRunHistoryResult({ ...base, paidOn: "2026-11-23", daysLate: 3 })).toEqual({
      label: "3 días tarde",
      tone: "warning",
    });
    expect(payRunHistoryResult({ ...base, daysLate: 1 }).label).toBe("1 día tarde");
  });

  it("pagado antes → días antes, sin alarma", () => {
    expect(payRunHistoryResult({ ...base, daysLate: -2 })).toEqual({ label: "2 días antes", tone: "success" });
  });

  it("parcial y sin pagar no inventan fecha", () => {
    expect(payRunHistoryResult({ ...base, state: "partial", paidOn: null, daysLate: null }).label).toBe(
      "Pagado en parte",
    );
    expect(payRunHistoryResult({ ...base, state: "pending", paidOn: null, daysLate: null }).label).toBe(
      "Falta registrar",
    );
  });
});

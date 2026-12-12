import { describe, expect, it } from "vitest";
import type { DriverAdvance } from "../../domain/entities";
import {
  advanceDeductedAmount,
  advanceDeliveredAmount,
  advanceVisibleBalance,
} from "./advanceOpenAmounts";

function makeAdvance(overrides: Partial<DriverAdvance> = {}): DriverAdvance {
  return {
    id: "adv-1",
    tenantId: "tenant-1",
    folio: "ANT-1",
    employeeId: "emp-1",
    tripId: null,
    amount: 8000,
    balanceRemaining: 4000,
    availableBalance: 4000,
    currency: "MXN",
    category: "cash_advance",
    status: "partially_applied",
    disbursedAt: "2026-11-01T12:00:00Z",
    paymentMethod: "cash",
    bankReference: null,
    notes: null,
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T12:00:00Z",
    ...overrides,
  };
}

describe("advanceOpenAmounts (TEC-B F7)", () => {
  it("Entregado / Descontado / Saldo", () => {
    const adv = makeAdvance();
    expect(advanceDeliveredAmount(adv)).toBe(8000);
    expect(advanceVisibleBalance(adv)).toBe(4000);
    expect(advanceDeductedAmount(adv)).toBe(4000);
  });

  it("prefiere availableBalance como saldo visible", () => {
    const adv = makeAdvance({
      balanceRemaining: 5000,
      availableBalance: 3000,
    });
    expect(advanceVisibleBalance(adv)).toBe(3000);
    expect(advanceDeductedAmount(adv)).toBe(5000);
  });
});

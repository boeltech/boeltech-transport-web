import { describe, expect, it } from "vitest";
import type { DriverAdvance } from "../../domain/entities";
import {
  advanceAvailableAmount,
  advanceBalance,
  advanceDeductedAmount,
  advanceDeliveredAmount,
  advanceExceedsPayment,
  advanceNextDeductionAmount,
  advanceReservedAmount,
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
    expect(advanceBalance(adv)).toBe(4000);
    expect(advanceDeductedAmount(adv)).toBe(4000);
  });

  it.each([
    // [caso, amount, balance, reservado, disponible, descontado]
    ["sin reserva", 1000, 1000, 0, 1000, 0],
    ["reserva parcial", 1000, 1000, 400, 600, 0],
    ["reserva total", 3000, 3000, 3000, 0, 0],
    ["descontado en parte + reserva", 8000, 4000, 2000, 2000, 4000],
    ["saldo 5,000 con 2,000 reservados", 8000, 5000, 2000, 3000, 3000],
  ])(
    "%s: lo reservado no cuenta como descontado",
    (_caso, amount, balanceRemaining, reservedAmount, available, deducted) => {
      const adv = makeAdvance({
        amount,
        balanceRemaining,
        reservedAmount,
        availableBalance: available,
      });
      expect(advanceBalance(adv)).toBe(balanceRemaining);
      expect(advanceDeductedAmount(adv)).toBe(deducted);
      expect(advanceReservedAmount(adv)).toBe(reservedAmount);
      expect(advanceAvailableAmount(adv)).toBe(available);
      expect(advanceDeductedAmount(adv) + advanceBalance(adv)).toBe(amount);
    },
  );

  it("WEB-1: reservedAmount ausente se comporta como 0", () => {
    const adv = makeAdvance({
      reservedAmount: undefined,
      availableBalance: undefined,
    });
    expect(advanceReservedAmount(adv)).toBe(0);
    expect(advanceAvailableAmount(adv)).toBe(4000);
    expect(advanceExceedsPayment(adv, new Map([["emp-1", 500]]))).toBe(true);
  });

  it("availableBalance ausente: disponible = saldo − reservado, sin bajar de 0", () => {
    expect(
      advanceAvailableAmount(
        makeAdvance({ reservedAmount: 1500, availableBalance: undefined }),
      ),
    ).toBe(2500);
    expect(
      advanceAvailableAmount(
        makeAdvance({ reservedAmount: 5000, availableBalance: undefined }),
      ),
    ).toBe(0);
  });

  it.each([
    // [caso, disponible, plan, pago, a descontar, supera]
    ["sin plan", 1500, null, 1000, 1500, true],
    ["plan en 0 = sin plan", 1500, 0, 1000, 1500, true],
    ["plan que cabe", 1500, 500, 600, 500, false],
    ["plan que no cabe", 1500, 500, 400, 500, true],
    ["plan mayor al disponible", 300, 500, 400, 300, false],
    ["igual al pago", 1000, null, 1000, 1000, false],
    ["pago en 0", 1500, null, 0, 1500, true],
  ])(
    "%s: compara lo que descontaría el siguiente corte",
    (_caso, available, periodDeductionCap, payment, deduction, exceeds) => {
      const adv = makeAdvance({
        amount: available,
        balanceRemaining: available,
        availableBalance: available,
        periodDeductionCap,
      });
      expect(advanceNextDeductionAmount(adv)).toBe(deduction);
      expect(advanceExceedsPayment(adv, new Map([["emp-1", payment]]))).toBe(
        exceeds,
      );
    },
  );

  it("supera su pago: abierto, sin reserva y saldo mayor al estimado", () => {
    const estimated = new Map([["emp-1", 500]]);
    expect(advanceExceedsPayment(makeAdvance(), estimated)).toBe(true);
    expect(
      advanceExceedsPayment(makeAdvance(), new Map([["emp-1", 4000]])),
    ).toBe(false);
    expect(advanceExceedsPayment(makeAdvance(), new Map())).toBe(false);
    expect(advanceExceedsPayment(makeAdvance())).toBe(false);
    expect(
      advanceExceedsPayment(
        makeAdvance({ reservedAmount: 1000, availableBalance: 3000 }),
        estimated,
      ),
    ).toBe(false);
    expect(
      advanceExceedsPayment(
        makeAdvance({ status: "pending_disbursement" }),
        estimated,
      ),
    ).toBe(false);
  });
});

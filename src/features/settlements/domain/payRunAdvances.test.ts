import { describe, expect, it } from "vitest";
import type { DriverAdvance } from "./entities";
import type { PayRunOperator } from "./payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "./payRun";
import {
  payRunAdvancesToApply,
  resolvePayRunAdvanceSelections,
} from "./payRunAdvances";

function operator(
  employeeId: string,
  suggestedAdvanceDeduction: number,
): PayRunOperator {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    employeeId,
    employeeFullName: employeeId,
    employmentType: "employee",
    salaryType: "weekly",
    paymentMethod: "bank_transfer",
    group: "ready",
    lines: [],
    arrearsPeriods: 0,
    estimatedNet: 5_000,
    suggestedAdvanceDeduction,
    warnings: [],
    primaryReason: null,
  };
}

function advance(
  id: string,
  employeeId: string,
  balance: number,
  status: DriverAdvance["status"] = "disbursed",
): DriverAdvance {
  return {
    id,
    tenantId: "tenant-1",
    folio: id,
    employeeId,
    tripId: null,
    amount: balance,
    balanceRemaining: balance,
    availableBalance: balance,
    currency: "MXN",
    category: "loan",
    status,
    disbursedAt: "2026-12-01T10:00:00.000Z",
    paymentMethod: "cash",
    bankReference: null,
    notes: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  };
}

describe("payRunAdvances", () => {
  it("aplica la sugerencia al anticipo abierto con mayor saldo", () => {
    const selections = resolvePayRunAdvanceSelections(
      [operator("emp-1", 1_500)],
      [
        advance("adv-small", "emp-1", 900),
        advance("adv-large", "emp-1", 4_000, "partially_applied"),
      ],
    );

    expect(payRunAdvancesToApply(selections)).toEqual([
      {
        employeeId: "emp-1",
        advanceId: "adv-large",
        amountToDeduct: 1_500,
      },
    ]);
  });

  it("no reparte entre anticipos cuando ninguno cubre la sugerencia", () => {
    const selections = resolvePayRunAdvanceSelections(
      [operator("emp-1", 1_500)],
      [
        advance("adv-1", "emp-1", 900),
        advance("adv-2", "emp-1", 700),
      ],
    );

    expect(selections[0]?.canApply).toBe(false);
    expect(payRunAdvancesToApply(selections)).toEqual([]);
  });

  it("ignora anticipos no entregados y operadores sin sugerencia", () => {
    const selections = resolvePayRunAdvanceSelections(
      [operator("emp-1", 0), operator("emp-2", 500)],
      [advance("adv-pending", "emp-2", 1_000, "pending_disbursement")],
    );

    expect(selections).toEqual([]);
  });

  it("QA-10: elige el anticipo libre aunque el reservado en parte tenga más saldo", () => {
    const selections = resolvePayRunAdvanceSelections(
      [operator("emp-1", 800)],
      [
        {
          ...advance("adv-reserved", "emp-1", 3_000),
          reservedAmount: 500,
          availableBalance: 2_500,
        },
        { ...advance("adv-free", "emp-1", 800), reservedAmount: 0 },
      ],
    );

    expect(payRunAdvancesToApply(selections)).toEqual([
      { employeeId: "emp-1", advanceId: "adv-free", amountToDeduct: 800 },
    ]);
  });

  it("QA-10: sin selección cuando todos los anticipos del operador están reservados", () => {
    const selections = resolvePayRunAdvanceSelections(
      [operator("emp-1", 800)],
      [
        {
          ...advance("adv-1", "emp-1", 3_000),
          reservedAmount: 500,
          availableBalance: 2_500,
        },
        {
          ...advance("adv-2", "emp-1", 1_000),
          reservedAmount: 100,
          availableBalance: 900,
        },
      ],
    );

    expect(selections).toEqual([]);
    expect(payRunAdvancesToApply(selections)).toEqual([]);
  });
});

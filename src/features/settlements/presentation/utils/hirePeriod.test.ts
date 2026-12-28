import { describe, expect, it } from "vitest";
import type { PeriodicBlockPreview, SettlementPreview } from "../../domain/entities";
import { previewHireNotice, withPaidDays } from "./hirePeriod";

function preview(
  block: Partial<PeriodicBlockPreview>,
  overrides: Partial<SettlementPreview> = {},
): SettlementPreview {
  return {
    eligibleTrips: [],
    summary: { totalReimbursements: 0 },
    periodicBlock: { status: "included", settlement: null, suggestedPeriodStart: null, ...block },
    ...overrides,
  } as unknown as SettlementPreview;
}

const beforeHire = {
  status: "not_applicable",
  hireDate: "2026-11-16",
  notOwedReason: "before_hire",
} as const;
const salary = (included: boolean) =>
  [{ concept: "base_salary", amount: 3200, fullAmount: 6000, included }] as const;

describe("previewHireNotice", () => {
  it.each([
    [
      "anterior al ingreso, sin nada que pagar",
      preview(beforeHire),
      "Ingresó el 16 nov 2026, después de este periodo: no lleva sueldo, pagos fijos ni descuentos de la tarifa.",
    ],
    [
      "anterior al ingreso, con gastos",
      preview(beforeHire, {
        summary: { totalReimbursements: 300 } as SettlementPreview["summary"],
      }),
      "Ingresó el 16 nov 2026, después de este periodo: solo se pagan sus viajes y gastos.",
    ],
    [
      "periodo del ingreso",
      preview({
        hireDate: "2026-11-23",
        proration: { workedDays: 8, divisorDays: 15 },
        concepts: salary(true),
      }),
      "Ingresó el 23 nov 2026: se pagan 8 de 15 días.",
    ],
    [
      "un solo día",
      preview({
        hireDate: "2026-11-30",
        proration: { workedDays: 1, divisorDays: 15 },
        concepts: salary(true),
      }),
      "Ingresó el 30 nov 2026: se paga 1 de 15 días.",
    ],
    [
      "los fijos no van en este pago",
      preview({
        hireDate: "2026-11-23",
        proration: { workedDays: 8, divisorDays: 15 },
        concepts: salary(false),
      }),
      null,
    ],
    [
      "periodo completo",
      preview({ hireDate: "2026-11-16", proration: null, concepts: salary(true) }),
      null,
    ],
    ["API anterior", preview({ concepts: salary(true) }), null],
  ])("%s", (_case, data, expected) => {
    expect(previewHireNotice(data)).toBe(expected);
  });

  it("agrega los días al concepto solo si es proporcional", () => {
    const { periodicBlock } = preview({ proration: { workedDays: 8, divisorDays: 15 } });
    expect(withPaidDays("Sueldo base", periodicBlock)).toBe("Sueldo base · 8 de 15 días");
    expect(withPaidDays("Sueldo base", preview({}).periodicBlock)).toBe("Sueldo base");
  });
});

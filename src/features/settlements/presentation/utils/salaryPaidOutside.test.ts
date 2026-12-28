import { describe, expect, it } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { PeriodicBlockPreview, SettlementPreview } from "../../domain/entities";
import type { PeriodBlockConcept, PeriodBlockConceptAmount } from "../../domain/externalPayments";
import { paidDateRange } from "./externalPaymentsFormat";
import {
  estimateNet,
  externalPaymentCreateError,
  previewConfirmsPayment,
  shouldAskSalary,
  toExternalPeriodPayment,
} from "./salaryPaidOutside";

const concepts: PeriodBlockConceptAmount[] = [
  { concept: "base_salary", amount: 1000, included: true },
  { concept: "fixed_allowances", amount: 300, included: true },
  { concept: "template_deductions", amount: -300, included: true },
];
const block = (over: Partial<PeriodicBlockPreview> = {}): PeriodicBlockPreview => ({
  status: "included",
  settlement: null,
  suggestedPeriodStart: null,
  canPayTripOnly: true,
  concepts,
  ...over,
});
const preview = (periodicBlock = block(), deduction = 300) =>
  ({
    periodicBlock,
    deductions: [
      { id: "d1", type: "tax_withholding", label: "ISR", amount: deduction, requestedAmount: deduction },
    ],
    summary: {
      totalCommissions: 2500,
      totalBaseSalary: 1000,
      totalFixedAllowances: 300,
      totalReimbursements: 700,
      totalDeductions: deduction,
    },
  }) as unknown as SettlementPreview;

describe("salaryPaidOutside", () => {
  it.each([
    ["con sueldo", block(), true],
    ["API sin la opción", block({ canPayTripOnly: undefined }), false],
    ["API sin montos", block({ concepts: undefined }), false],
    ["contratista", block({ status: "not_applicable", concepts: null }), false],
    ["ya declarado", block({ status: "excluded_external" }), false],
    ["todo en $0", block({ concepts: concepts.map((row) => ({ ...row, amount: 0 })) }), false],
  ])("pregunta: %s", (_case, periodicBlock, expected) => {
    expect(shouldAskSalary(periodicBlock)).toBe(expected);
  });

  it("traduce las casillas al contrato", () => {
    const uncovered = (...list: PeriodBlockConcept[]) => new Set(list);
    expect(toExternalPeriodPayment(concepts, uncovered())).toEqual({ scope: "full" });
    expect(toExternalPeriodPayment(concepts, uncovered("fixed_allowances"))).toEqual({
      scope: "partial",
      covers: ["base_salary", "template_deductions"],
    });
    expect(
      toExternalPeriodPayment(
        concepts,
        uncovered("base_salary", "fixed_allowances", "template_deductions"),
      ),
    ).toBeNull();
  });

  it("un concepto en $0 va con lo pagado y no alcanza por sí solo", () => {
    const withZero = concepts.map((row) =>
      row.concept === "fixed_allowances" ? { ...row, amount: 0 } : row,
    );
    expect(toExternalPeriodPayment(withZero, new Set(["template_deductions"]))).toEqual({
      scope: "partial",
      covers: ["base_salary", "fixed_allowances"],
    });
    expect(
      toExternalPeriodPayment(withZero, new Set(["base_salary", "template_deductions"])),
    ).toBeNull();
  });

  it("solo confirma la vista previa que excluye justo lo marcado", () => {
    const excluded = (included: PeriodBlockConcept[]) =>
      preview(
        block({
          status: "excluded_external",
          concepts: concepts.map((row) => ({ ...row, included: included.includes(row.concept) })),
        }),
      );
    expect(previewConfirmsPayment(excluded([]), { scope: "full" })).toBe(true);
    expect(previewConfirmsPayment(excluded(["fixed_allowances"]), { scope: "full" })).toBe(false);
    expect(
      previewConfirmsPayment(excluded(["fixed_allowances"]), {
        scope: "partial",
        covers: ["base_salary", "template_deductions"],
      }),
    ).toBe(true);
    expect(previewConfirmsPayment(preview(), { scope: "full" })).toBe(false);
    expect(previewConfirmsPayment(undefined, { scope: "full" })).toBe(false);
  });

  it("netos del ejemplo: $4,200, $3,200 y $3,500", () => {
    const inputs = { manualItems: [], advancesDeducted: 0, confirmedReimbursements: 0 };
    const net = (...paid: PeriodBlockConcept[]) => estimateNet(preview(), new Set(paid), inputs);
    expect(net()).toBe(4200);
    expect(net("base_salary", "fixed_allowances", "template_deductions")).toBe(3200);
    expect(net("base_salary", "template_deductions")).toBe(3500);
    expect(
      estimateNet(preview(), new Set(), { ...inputs, advancesDeducted: 200, confirmedReimbursements: 50 }),
    ).toBe(4050);
  });

  it("rangos de fecha de pago, también al cruzar de año", () => {
    expect(paidDateRange("any", "2026-12-26")).toEqual({});
    expect(paidDateRange("this_month", "2026-12-26")).toEqual({
      paidFrom: "2026-12-01",
      paidTo: "2026-12-26",
    });
    expect(paidDateRange("last_month", "2027-01-05")).toEqual({
      paidFrom: "2026-12-01",
      paidTo: "2026-12-31",
    });
    expect(paidDateRange("last_3_months", "2027-01-05")).toEqual({
      paidFrom: "2026-11-01",
      paidTo: "2027-01-05",
    });
  });
});

describe("externalPaymentCreateError", () => {
  it("ST-1: el alta de un periodo anterior al ingreso muestra el motivo del API", () => {
    const message = "No hay nada que pagar en este periodo.";
    expect(externalPaymentCreateError(new ApiError(message, 422, "PERIOD_BEFORE_HIRE"))).toBe(
      message,
    );
    expect(externalPaymentCreateError(new ApiError(message, 422, "OTRO"))).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import type { PayRunLine, PayRunOperator } from "../../domain/payRun";
import {
  payRunReasonExplanation,
  payRunReasonLabel,
  payRunReasonSentence,
  payRunReasonSentences,
} from "./payRunReasons";

const baseLine: PayRunLine = {
  periodStart: "2026-11-30",
  periodEnd: "2026-12-06",
  isArrears: false,
  settlementId: null,
  settlementNumber: null,
  status: null,
  payRunDate: null,
  estimatedNet: 100,
  estimatedGross: 100,
  suggestedAdvanceDeduction: null,
  tripIds: [],
  warnings: [],
  effect: "blocking",
  primaryReason: null,
};

function operator(lines: Partial<PayRunLine>[], overrides: Partial<PayRunOperator> = {}): PayRunOperator {
  return {
    employeeId: "e",
    employeeFullName: "E",
    employmentType: "employee",
    salaryType: "weekly",
    paymentMethod: "bank_transfer",
    group: "attention",
    lines: lines.map((l) => ({ ...baseLine, ...l })),
    arrearsPeriods: 0,
    estimatedNet: 100,
    suggestedAdvanceDeduction: 0,
    warnings: [],
    primaryReason: null,
    ...overrides,
  };
}

describe("payRunReasons (V4 R6)", () => {
  it("dice el problema en frase propia, no el mensaje de la mesa de corte", () => {
    const op = operator([
      {
        primaryReason: "missing_ack_no_rule",
        warnings: [{ code: "missing_ack_no_rule", message: "Hay 1 viaje(s) sin regla; excluye la fila" }],
      },
      {
        primaryReason: "missing_ack_no_rule",
        warnings: [{ code: "missing_ack_no_rule", message: "Hay 3 viaje(s) sin regla; excluye la fila" }],
      },
    ]);
    expect(payRunReasonSentences(op)).toEqual(["Tiene viajes sin regla de comisión por confirmar"]);
  });

  it("sin tarifa (línea excluida) y código sin frase propia usa el mensaje del API", () => {
    const op = operator(
      [{ effect: "excluded", primaryReason: "no_payable_template" }],
      { primaryReason: "no_payable_template" },
    );
    expect(payRunReasonSentence(op)).toBe("Sin tarifa pagable en estas fechas");

    const other = operator([], {
      group: "excluded",
      warnings: [{ code: "too_many_pending_periods", message: "Demasiados periodos" }],
    });
    expect(payRunReasonSentence(other)).toBe("Demasiados periodos");
  });

  it("da badge y explicación operativa para la fila Revisa", () => {
    const zeroKm = operator(
      [
        {
          primaryReason: "missing_ack_zero_km",
          warnings: [
            {
              code: "missing_ack_zero_km",
              message: "Se aplica el mínimo de $1,500.00",
            },
          ],
        },
      ],
      { primaryReason: "missing_ack_zero_km" },
    );
    expect(payRunReasonLabel(zeroKm)).toBe("Viaje sin km");
    expect(payRunReasonExplanation(zeroKm)).toBe(
      "se paga el mínimo de $1,500.00 si no lo confirmas",
    );

    const noTariff = operator([], {
      primaryReason: "no_payable_template",
    });
    expect(payRunReasonLabel(noTariff)).toBe("Sin tarifa");
    expect(payRunReasonExplanation(noTariff)).toBe(
      "al asignarle tarifa entra a este corte",
    );
  });
});

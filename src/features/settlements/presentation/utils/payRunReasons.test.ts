import { describe, expect, it } from "vitest";
import type { PayRunLine, PayRunOperator } from "../../domain/payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "../../domain/payRun";
import {
  isExcludedByHire,
  payRunOperatorSublabel,
  payRunReasonExplanation,
  payRunReasonLabel,
  payRunReasonSentence,
  payRunReasonSentences,
} from "./payRunReasons";

const baseLine: PayRunLine = {
  ...EMPTY_PAY_RUN_TEMPLATE,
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
    ...EMPTY_PAY_RUN_TEMPLATE,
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

describe("payRunOperatorSublabel · viajes (ST-10)", () => {
  const label = (...lines: Partial<PayRunLine>[]) =>
    payRunOperatorSublabel(operator(lines, { group: "ready", templateName: "Foráneo", templateVersion: 2 }));

  it("dice lo mismo antes y después de crear el pago", () => {
    expect(label({ tripIds: ["t1", "t2"], tripsCount: 2 })).toBe("Foráneo v2 · 2 viajes");
    expect(label({ settlementId: "s1", tripsCount: 2 })).toBe("Foráneo v2 · 2 viajes");
  });

  it("solo sueldo o sin el dato: sin conteo", () => {
    expect(label({ tripsCount: 0 })).toBe("Foráneo v2");
    expect(label({ settlementId: "s1" })).toBe("Foráneo v2");
    const old = [{ settlementId: "s1" }, { settlementId: "s2", periodStart: "2026-11-23" }];
    expect(payRunOperatorSublabel(operator(old, { group: "ready" }))).toBe("2 semanas");
  });
});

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

  it("TB3R2-P3-3: respaldo de dos tarifas dice «en uso», no «vigente»", () => {
    const op = operator(
      [{ primaryReason: "template_change_in_period", warnings: [] }],
      { primaryReason: "template_change_in_period" },
    );
    expect(payRunReasonExplanation(op)).toBe("toda la semana va con la tarifa en uso");
  });

  it("TB3R2-P3-5: sublabel usa template_name del pay-run (y fallback a avisos si es null)", () => {
    const ready = operator(
      [
        {
          effect: "includable",
          primaryReason: null,
          tripIds: ["a", "b", "c", "d", "e"],
          templateName: "Foráneo estándar",
          templateVersion: 2,
        },
      ],
      {
        group: "ready",
        primaryReason: null,
        templateName: "Foráneo estándar",
        templateVersion: 2,
      },
    );
    expect(payRunOperatorSublabel(ready)).toBe("Foráneo estándar v2 · 5 viajes");

    const transition = operator(
      [
        {
          primaryReason: "template_change_in_period",
          tripIds: ["t1", "t2"],
          templateName: "Tractocamión",
          templateVersion: 2,
          previousTemplateName: "Foráneo",
          previousTemplateVersion: 1,
          warnings: [],
        },
      ],
      {
        primaryReason: "template_change_in_period",
        templateName: "Tractocamión",
        templateVersion: 2,
        previousTemplateName: "Foráneo",
        previousTemplateVersion: 1,
      },
    );
    expect(payRunOperatorSublabel(transition)).toBe("Foráneo v1 → Tractocamión v2");

    const fromWarning = operator(
      [
        {
          effect: "includable",
          primaryReason: null,
          tripIds: ["a", "b", "c", "d", "e"],
          warnings: [
            {
              code: "missing_ack_zero_km",
              message: "Se aplica el mínimo de la tarifa Foráneo estándar v2",
            },
          ],
        },
      ],
      { primaryReason: "missing_ack_zero_km" },
    );
    expect(payRunOperatorSublabel(fromWarning)).toBe("Foráneo estándar v2 · 5 viajes");

    const noTariff = operator(
      [
        {
          effect: "excluded",
          primaryReason: "no_payable_template",
          tripIds: ["x", "y"],
        },
      ],
      { primaryReason: "no_payable_template" },
    );
    expect(payRunOperatorSublabel(noTariff)).toBe("Sin tarifa · 2 viajes");
  });
});

describe("payRunReasons · QA-37: periodo anterior a la fecha", () => {
  it("dice el motivo y no pone «0 quincenas»", () => {
    const before = operator([], {
      group: "excluded",
      salaryType: "biweekly",
      primaryReason: "before_start_date",
      warnings: [{ code: "before_start_date", message: "Mensaje del API" }],
    });
    expect(payRunReasonSentence(before)).toBe(
      "Este periodo es anterior a la fecha desde la que pagas en Tlamx",
    );
    expect(payRunOperatorSublabel(before)).toBe("");
  });
});

describe("payRunReasons · ST-1: ingreso", () => {
  const beforeHire = {
    code: "period_before_hire" as const,
    message:
      "Ingresó el 16 nov 2026, después de este periodo: no lleva sueldo, pagos fijos ni descuentos de la tarifa.",
  };

  it("el ingreso va antes que «No tiene nada que pagar»", () => {
    const op = operator(
      [
        {
          effect: "excluded",
          primaryReason: "nothing_to_pay",
          warnings: [{ code: "nothing_to_pay", message: "Sin nada que pagar" }, beforeHire],
        },
      ],
      { group: "excluded", primaryReason: "nothing_to_pay" },
    );
    expect(payRunReasonSentence(op)).toBe(beforeHire.message);
    expect(isExcludedByHire(op)).toBe(true);
    // El mensaje dice «la tarifa.» y no nombra ninguna.
    expect(payRunOperatorSublabel(op)).toBe("1 semana");
  });

  it("otro motivo de exclusión no cede su lugar", () => {
    const op = operator(
      [{ effect: "excluded", primaryReason: "contractor_excluded", warnings: [beforeHire] }],
      { group: "excluded", primaryReason: "contractor_excluded" },
    );
    expect(payRunReasonSentence(op)).toBe("Es contratista y no entra en la corrida");
    expect(isExcludedByHire(op)).toBe(false);
  });
});

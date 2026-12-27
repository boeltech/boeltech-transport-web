import { describe, expect, it } from "vitest";
import type { AdjustmentContext } from "../../domain/settlementAdjustments";
import {
  adjustmentFormDefaults,
  adjustmentFormSchema,
  rebaseLines,
  toAdjustmentAmounts,
} from "./adjustmentForm";

const line = (itemId: string, amount: number, extra = {}) => ({
  itemId,
  itemType: "base_salary" as const,
  concept: itemId,
  tripId: null,
  tripCode: null,
  isDeduction: false,
  originalAmount: amount,
  currentAmount: amount,
  editable: true,
  lockedReason: null,
  ...extra,
});

const context: AdjustmentContext = {
  settlement: {
    id: "set-1",
    settlementNumber: "LIQ-1",
    periodStart: "2026-11-23",
    periodEnd: "2026-11-29",
    netAmount: 3850,
  },
  baselineRevision: "rev-1",
  currentNet: 3850,
  lines: [line("sueldo", 3000), line("anticipo", 500, { isDeduction: true, editable: false })],
  adjustments: [],
  inProcess: null,
  overpayBalance: 0,
  deductionNotice: { code: "employee_110_I", version: "v1" },
  nextCut: { available: true, reason: null },
};

const defaults = () => adjustmentFormDefaults(context, null);
const withSalary = (amount: number) => {
  const values = defaults();
  values.lines[0]!.amount = amount;
  return values;
};

describe("adjustmentForm", () => {
  it("«En partes» es el valor inicial, sin importe por pago", () => {
    expect(defaults()).toMatchObject({ deductHow: "parts", cap: undefined });
  });

  it("manda solo lo que cambió; sin cambios no hay nada que calcular", () => {
    expect(toAdjustmentAmounts(defaults(), "rev-1")).toBeNull();
    expect(toAdjustmentAmounts(withSalary(3400), "rev-1")).toEqual({
      baselineRevision: "rev-1",
      lines: [{ itemId: "sueldo", correctedAmount: 3400 }],
      newItems: [],
      resolution: "separate_payment",
    });
  });

  it("de más en partes: espera el importe por pago; la diferencia no", () => {
    const values = withSalary(1800);
    expect(toAdjustmentAmounts(values, "rev-1")).toBeNull();
    expect(toAdjustmentAmounts(values, "rev-1", "full")).toMatchObject({
      resolution: "deduct",
      periodDeductionCap: null,
    });
    expect(toAdjustmentAmounts({ ...values, cap: 500 }, "rev-1")).toMatchObject({
      periodDeductionCap: 500,
    });
  });

  it("un concepto de menos de 3 letras no se calcula ni se envía", () => {
    const values = { ...defaults(), items: [{ description: "ab", tripId: null, amount: 80 }] };
    expect(toAdjustmentAmounts(values, "rev-1")).toBeNull();
    const result = adjustmentFormSchema.safeParse({ ...values, reason: "Faltó algo" });
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "items.0.description",
    ]);
  });

  it("si cambió el total vigente, conserva lo escrito y renueva lo demás", () => {
    const written = withSalary(3400).lines;
    const next = {
      ...context,
      lines: [line("sueldo", 3100), line("bono", 200)],
    };
    expect(rebaseLines(written, next)).toMatchObject([
      { itemId: "sueldo", current: 3100, amount: 3400 },
      { itemId: "bono", current: 200, amount: 200 },
    ]);
    expect(rebaseLines(defaults().lines, next)[0]).toMatchObject({ amount: 3100 });
  });
});

describe("siguiente corte no disponible", () => {
  const draft = {
    items: [],
    adjustment: { delta: 100, resolution: "next_cut", reason: null, periodCap: null, agreedOn: null },
  } as unknown as Parameters<typeof adjustmentFormDefaults>[1];

  it("un borrador que lo tenía abre con «pago aparte»", () => {
    expect(adjustmentFormDefaults(context, draft).payWhen).toBe("next_cut");
    expect(
      adjustmentFormDefaults(
        { ...context, nextCut: { available: false, reason: "inactive" } },
        draft,
      ).payWhen,
    ).toBe("separate_payment");
  });
});

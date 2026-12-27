import { describe, expect, it } from "vitest";
import type { PayRunDetail, PayRunLine, PayRunOperator } from "./payRun";
import {
  activeAdjustments,
  adjustmentsToPreview,
  applyPayRunAdjustments,
  canAdjustOperator,
  countAdjustments,
  isFullyRemoved,
  lineAdjustmentsToSend,
  operatorWeeks,
  setLineAdjustment,
  type PayRunAdjustments,
  type PayRunLineAdjustment,
} from "./payRunAdjustments";

const line = (day: string, overrides: Partial<PayRunLine> = {}) =>
  ({
    periodStart: `2026-11-${day}`,
    periodEnd: `2026-11-${day}`,
    isArrears: true,
    settlementId: null,
    effect: "includable",
    estimatedNet: 100,
    ...overrides,
  }) as PayRunLine;
const operator = (lines: PayRunLine[], overrides: Partial<PayRunOperator> = {}) =>
  ({ employeeId: "a", group: "ready", lines, estimatedNet: 200, ...overrides }) as PayRunOperator;
const run = (...ready: PayRunOperator[]) =>
  ({ groups: { attention: [], ready, excluded: [] } }) as unknown as PayRunDetail;
const removed = (day: string): PayRunLineAdjustment => ({
  employeeId: "a",
  periodStart: `2026-11-${day}`,
  periodEnd: `2026-11-${day}`,
  exclude: true,
});
const bonus = (day: string): PayRunLineAdjustment => ({
  employeeId: "a",
  periodStart: `2026-11-${day}`,
  periodEnd: `2026-11-${day}`,
  customItems: [{ itemType: "bonus", description: "x", amount: 1 }],
});
const saved = (...lines: PayRunLineAdjustment[]): PayRunAdjustments => new Map([["a", lines]]);

describe("ajustes guardados", () => {
  it("reemplaza por semana, en orden, y se vacía al quitar el último", () => {
    let current = setLineAdjustment(new Map(), "a", bonus("16"), bonus("16"));
    current = setLineAdjustment(current, "a", removed("09"), removed("09"));
    current = setLineAdjustment(current, "a", removed("16"), removed("16"));
    expect(current.get("a")).toEqual([removed("09"), removed("16")]);
    current = setLineAdjustment(current, "a", removed("09"), null);
    current = setLineAdjustment(current, "a", removed("16"), null);
    expect(current.size).toBe(0);
  });

  it("al recargar conserva los que aplican y suelta semanas con folio o que ya no están", () => {
    const current = saved(bonus("02"), bonus("09"), removed("16"));
    const reloaded = run(operator([line("09", { settlementId: "s" }), line("16")]));
    expect(activeAdjustments(current, reloaded).get("a")).toEqual([removed("16")]);
    const same = run(operator([line("02"), line("09"), line("16")]));
    expect(activeAdjustments(current, same)).toBe(current);
  });

  it("cuenta y envía solo los de quienes entran", () => {
    expect(countAdjustments([bonus("09"), removed("16")])).toEqual({ adjusted: 1, removed: 1 });
    expect(lineAdjustmentsToSend(saved(bonus("09")), ["b"])).toEqual([]);
    expect(lineAdjustmentsToSend(saved(bonus("09")), ["b", "a"])).toEqual([bonus("09")]);
  });
});

describe("quién se puede ajustar", () => {
  it("solo quien trae un atraso sin folio", () => {
    expect(canAdjustOperator(operator([line("09"), line("16", { isArrears: false })]))).toBe(true);
    expect(canAdjustOperator(operator([line("16", { isArrears: false })]))).toBe(false);
    expect(canAdjustOperator(operator([line("09", { settlementId: "s" })]))).toBe(false);
  });

  it("queda fuera cuando no le queda ningún pago; uno con folio lo mantiene", () => {
    const both = [removed("09"), removed("16")];
    expect(isFullyRemoved(operator([line("09"), line("16")]), both)).toBe(true);
    expect(isFullyRemoved(operator([line("09"), line("16")]), [removed("09")])).toBe(false);
    expect(
      isFullyRemoved(operator([line("02", { settlementId: "s" }), line("09")]), [removed("09")]),
    ).toBe(false);
  });
});

describe("corte con ajustes", () => {
  const original = run(operator([line("09"), line("16")]));

  it("usa el operador de la vista previa y conserva la semana sacada para mostrarla", () => {
    const preview = operator([line("16", { estimatedNet: 777 })], { group: "attention" });
    const result = applyPayRunAdjustments(
      original,
      saved(removed("09")),
      new Map([["a", { status: "ready", operator: preview }]]),
    );
    expect(result.run.groups.ready).toEqual([]);
    const shown = result.run.groups.attention[0]!;
    expect(shown.lines.map((item) => item.estimatedNet)).toEqual([777]);
    const adjustment = result.byEmployee.get("a")!;
    expect(operatorWeeks({ ...shown, adjustment }).map((item) => item.periodStart)).toEqual([
      "2026-11-09",
      "2026-11-16",
    ]);
  });

  it.each([
    ["error", "attention"],
    ["loading", "ready"],
  ] as const)("sin importe (%s) queda marcado en %s", (status, group) => {
    const result = applyPayRunAdjustments(
      original,
      saved(bonus("09")),
      new Map([["a", { status }]]),
    );
    expect(result.byEmployee.get("a")!.status).toBe(status);
    expect(result.run.groups[group]).toHaveLength(1);
  });

  it("con todas sus semanas fuera no pide vista previa y pasa a los que quedan fuera", () => {
    const all = saved(removed("09"), removed("16"));
    expect(adjustmentsToPreview(all, original)).toEqual([]);
    const result = applyPayRunAdjustments(original, all, new Map());
    expect(result.byEmployee.get("a")!.status).toBe("removed");
    expect(result.run.groups.excluded[0]).toMatchObject({ lines: [], estimatedNet: 0 });
  });
});

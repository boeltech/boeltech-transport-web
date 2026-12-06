import { describe, expect, it } from "vitest";
import type { PayRunDetail, PayRunLine, PayRunOperator } from "../../domain/payRun";
import { buildOperatorPaySchedule } from "./operatorPaySchedule";

function line(periodStart: string, isArrears: boolean): PayRunLine {
  return { periodStart, isArrears } as unknown as PayRunLine;
}

function operator(employeeId: string, lines: PayRunLine[]): PayRunOperator {
  return { employeeId, lines } as unknown as PayRunOperator;
}

function run(
  payDate: string,
  groups: Partial<Record<"attention" | "ready" | "excluded", PayRunOperator[]>>,
): PayRunDetail {
  return {
    payDate,
    groups: { attention: [], ready: [], excluded: [], ...groups },
  } as unknown as PayRunDetail;
}

describe("buildOperatorPaySchedule", () => {
  it("toma el día de pago de la corrida y el primer periodo vencido", () => {
    const map = buildOperatorPaySchedule([
      run("2026-12-11", {
        ready: [operator("a", [line("2026-11-30", false)])],
        attention: [operator("b", [line("2026-11-23", true), line("2026-11-16", true), line("2026-11-30", false)])],
      }),
    ]);
    expect(map.get("a")).toEqual({ nextPay: "2026-12-11", owedSince: null });
    expect(map.get("b")).toEqual({ nextPay: "2026-12-11", owedSince: "2026-11-16" });
  });

  it("los excluidos no tienen próximo pago pero sí adeudo", () => {
    const map = buildOperatorPaySchedule([
      run("2026-12-11", { excluded: [operator("c", [line("2026-11-23", true)])] }),
    ]);
    expect(map.get("c")).toEqual({ nextPay: null, owedSince: "2026-11-23" });
  });

  it("en dos ritmos gana el pago más cercano y el adeudo más viejo", () => {
    const map = buildOperatorPaySchedule([
      run("2026-12-15", { ready: [operator("d", [line("2026-11-01", true)])] }),
      run("2026-12-11", { ready: [operator("d", [line("2026-11-23", true)])] }),
    ]);
    expect(map.get("d")).toEqual({ nextPay: "2026-12-11", owedSince: "2026-11-01" });
  });

  it("sin operador en ninguna corrida no hay entrada", () => {
    expect(buildOperatorPaySchedule([]).size).toBe(0);
  });
});

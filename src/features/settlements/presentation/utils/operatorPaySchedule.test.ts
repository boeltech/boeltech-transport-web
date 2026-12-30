import { describe, expect, it } from "vitest";
import type { PayRunDetail, PayRunLine, PayRunOperator } from "../../domain/payRun";
import { buildOperatorPaySchedule, formatOperatorNextPay } from "./operatorPaySchedule";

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
    expect(map.get("a")).toMatchObject({ nextPay: "2026-12-11", owedSince: null });
    expect(map.get("b")).toMatchObject({ nextPay: "2026-12-11", owedSince: "2026-11-16" });
  });

  it("los excluidos no tienen próximo pago pero sí adeudo", () => {
    const map = buildOperatorPaySchedule([
      run("2026-12-11", { excluded: [operator("c", [line("2026-11-23", true)])] }),
    ]);
    expect(map.get("c")).toMatchObject({ nextPay: null, owedSince: "2026-11-23" });
  });

  it("en dos ritmos gana el pago más cercano y el adeudo más viejo", () => {
    const map = buildOperatorPaySchedule([
      run("2026-12-15", { ready: [operator("d", [line("2026-11-01", true)])] }),
      run("2026-12-11", { ready: [operator("d", [line("2026-11-23", true)])] }),
    ]);
    expect(map.get("d")).toMatchObject({ nextPay: "2026-12-11", owedSince: "2026-11-01" });
  });

  it("sin operador en ninguna corrida no hay entrada", () => {
    expect(buildOperatorPaySchedule([]).size).toBe(0);
  });
});

describe("Próximo pago del API (ST-16)", () => {
  const paid = { periodStart: "2026-12-01", settlementId: "s1", status: "disbursed" };
  const text = (nextPayDate: string | null | undefined, group: "ready" | "excluded" = "ready") =>
    formatOperatorNextPay(
      buildOperatorPaySchedule([
        run("2026-12-15", {
          [group]: [{ employeeId: "x", nextPayDate, lines: [paid] } as unknown as PayRunOperator],
        }),
      ]).get("x"),
    ).text;

  it("corte pagado → el del corte siguiente; sin pagar → el de este", () => {
    expect(text("2026-12-31")).toBe("Jue 31 dic");
    expect(text("2026-12-15")).toBe("Mar 15 dic");
  });

  it("null → «—», aunque la línea tenga folio o esté fuera del corte", () => {
    expect(text(null)).toBe("—");
    expect(text(null, "excluded")).toBe("—");
  });

  it("sin el campo sigue la lógica anterior", () => {
    expect(text(undefined)).toBe("Mar 15 dic");
    expect(text(undefined, "excluded")).toBe("Fuera de la corrida");
  });
});

describe("Próximo pago por línea (A1 · CA6, CA7)", () => {
  function cutLine(overrides: Partial<PayRunLine> = {}): PayRunLine {
    return {
      periodStart: "2026-12-07",
      isArrears: false,
      settlementId: null,
      settlementNumber: null,
      effect: "excluded",
      primaryReason: null,
      warnings: [],
      ...overrides,
    } as unknown as PayRunLine;
  }
  const noTariff = cutLine({ primaryReason: "no_payable_template" });
  const label = (...runs: PayRunDetail[]) =>
    formatOperatorNextPay(buildOperatorPaySchedule(runs).get("x")).text;
  const attention = (...lines: PayRunLine[]) =>
    run("2026-12-14", { attention: [operator("x", lines)] });

  it("alguna línea pagable o con folio → fecha, aunque otra no tenga tarifa", () => {
    expect(label(attention(noTariff, cutLine({ effect: "includable" })))).toBe("Lun 14 dic");
    expect(label(attention(noTariff, cutLine({ effect: "blocking" })))).toBe("Lun 14 dic");
    expect(label(attention(noTariff, cutLine({ settlementId: "s1" })))).toBe("Lun 14 dic");
  });

  it("todas excluidas y alguna sin tarifa pagable → «—»", () => {
    expect(label(attention(cutLine(), noTariff))).toBe("—");
    expect(
      label(
        attention(
          cutLine({
            primaryReason: "nothing_to_pay",
            warnings: [{ code: "no_payable_template", message: "" }],
          }),
        ),
      ),
    ).toBe("—");
  });

  it("grupo excluded o en ningún corte → «Fuera de la corrida»", () => {
    expect(label(run("2026-12-14", { excluded: [operator("x", [noTariff])] }))).toBe(
      "Fuera de la corrida",
    );
    expect(label()).toBe("Fuera de la corrida");
  });

  it("todas excluidas por otro motivo → «Fuera de la corrida»", () => {
    expect(label(attention(cutLine({ primaryReason: "nothing_to_pay" })))).toBe(
      "Fuera de la corrida",
    );
  });

  it("sin líneas → fecha", () => {
    expect(label(attention())).toBe("Lun 14 dic");
  });

  it("en dos ritmos, «—» solo si ninguno da fecha", () => {
    const pays = run("2026-12-15", {
      ready: [operator("x", [cutLine({ effect: "includable" })])],
    });
    expect(label(attention(noTariff), pays)).toBe("Mar 15 dic");
    expect(label(pays, attention(noTariff))).toBe("Mar 15 dic");
    expect(label(attention(noTariff), run("2026-12-15", { excluded: [operator("x", [])] }))).toBe(
      "—",
    );
  });
});

import { describe, expect, it } from "vitest";
import type { DriverAdvance } from "./entities";
import type {
  PayRunAcknowledgement,
  PayRunDetail,
  PayRunLine,
  PayRunOperator,
} from "./payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "./payRun";
import { payRunAdvancesToApply, type PayRunAdvancesSource } from "./payRunAdvances";
import {
  ackCodesToConfirm,
  acknowledgementsFor,
  blockingReasons,
  buildAcknowledgement,
  buildPayRunView,
  needsStartDateToWrite,
  operatorsToWrite,
  payRunCutTotals,
  payRunStartDateArrears,
  payRunStages,
  pendingAckCodes,
} from "./payRunGroups";

function line(overrides: Partial<PayRunLine> = {}): PayRunLine {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    periodStart: "2026-11-30",
    periodEnd: "2026-12-06",
    isArrears: false,
    settlementId: null,
    settlementNumber: null,
    status: null,
    payRunDate: null,
    estimatedNet: 1000,
    estimatedGross: 1000,
    suggestedAdvanceDeduction: null,
    tripIds: [],
    warnings: [],
    effect: "includable",
    primaryReason: null,
    ...overrides,
  };
}

function operator(id: string, overrides: Partial<PayRunOperator> = {}): PayRunOperator {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    employeeId: id,
    employeeFullName: `Operador ${id}`,
    employmentType: "employee",
    salaryType: "weekly",
    paymentMethod: "bank_transfer",
    group: "ready",
    lines: [line()],
    arrearsPeriods: 0,
    estimatedNet: 1000,
    suggestedAdvanceDeduction: 0,
    warnings: [],
    primaryReason: null,
    ...overrides,
  };
}

const zeroKm = operator("km", {
  group: "attention",
  lines: [
    line({
      effect: "blocking",
      primaryReason: "missing_ack_zero_km",
      warnings: [{ code: "missing_ack_zero_km", message: "2 viajes sin km" }],
    }),
  ],
  estimatedNet: 500,
});

const noTariff = operator("tpl", {
  group: "attention",
  lines: [line({ effect: "blocking", primaryReason: "no_payable_template", estimatedNet: null })],
  estimatedNet: 0,
});

function detail(groups: Partial<PayRunDetail["groups"]>): PayRunDetail {
  return {
    salaryPeriod: "weekly",
    payDate: "2026-12-11",
    payDateSource: "configured",
    currentPeriod: { periodStart: "2026-11-30", periodEnd: "2026-12-06" },
    daysToPay: 2,
    operatorsCount: 3,
    attentionCount: 2,
    estimatedTotal: 2500,
    state: "to_review",
    nextPayDate: "2026-12-18",
    groups: { attention: [], ready: [], excluded: [], ...groups },
    totals: {
      bank_transfer: { operatorsCount: 1, estimatedTotal: 1000 },
      cash: { operatorsCount: 0, estimatedTotal: 0 },
    },
    actions: {
      singleStep: { allowed: true, reason: null },
      submit: { allowed: true, reason: null },
      approve: { allowed: true, reason: null },
      disburse: { allowed: true, reason: null },
    },
  };
}

describe("payRunGroups (F6)", () => {
  it("solo viajes por confirmar → se resuelve con «Confirmar viajes»; sin tarifa no", () => {
    expect(ackCodesToConfirm(zeroKm)).toEqual(["missing_ack_zero_km"]);
    expect(ackCodesToConfirm(noTariff)).toBeNull();
    expect(ackCodesToConfirm(operator("ok"))).toBeNull();
  });

  it("sin tarifa llega como línea excluida y aun así cuenta como lo que falta", () => {
    const excluded = operator("ex", {
      group: "attention",
      primaryReason: "no_payable_template",
      lines: [line({ effect: "excluded", primaryReason: "no_payable_template", estimatedNet: null })],
    });
    expect(blockingReasons(excluded)).toEqual(["no_payable_template"]);
    expect(ackCodesToConfirm(excluded)).toBeNull();
  });

  it("la confirmación mueve al operador a «Listos» y suma por método", () => {
    const cash = operator("cash", { paymentMethod: "cash", estimatedNet: 700 });
    const acks = new Map([["km", buildAcknowledgement("km", ["missing_ack_zero_km"])]]);
    const view = buildPayRunView(
      detail({ attention: [zeroKm, noTariff], ready: [operator("a"), cash] }),
      acks,
      { status: "ready", advances: [] },
    );

    expect(view.groups.attention.map((o) => o.employeeId)).toEqual(["tpl"]);
    expect(view.groups.ready.map((o) => o.employeeId)).toEqual(["a", "cash", "km"]);
    expect(view.readyByMethod).toEqual({ bank_transfer: 1500, cash: 700 });
    expect(view.readyTotal).toBe(2200);
    expect(view.uncalculatedCount).toBe(1);
    expect(acknowledgementsFor(view.groups.ready, acks)).toEqual([
      { employeeId: "km", acknowledgeZeroKmTrips: true },
    ]);
  });

  it("solo se escriben operadores con alguna línea sin liquidación", () => {
    const written = operator("w", { lines: [line({ settlementId: "s-1", effect: "created" })] });
    const arrears = operator("arr", {
      lines: [line({ settlementId: "s-2", effect: "created" }), line({ periodStart: "2026-12-07" })],
    });
    expect(operatorsToWrite([written, arrears, operator("new")])).toEqual(["arr", "new"]);
  });
});

describe("payRunStages (F7, P1-4)", () => {
  it("separa lo que falta crear, autorizar y registrar; un operador con varias semanas se registra una vez", () => {
    const stages = payRunStages([
      operator("a", { lines: [line()] }),
      operator("b", { lines: [line({ settlementId: "s-b", status: "pending_approval" })] }),
      operator("c", {
        paymentMethod: "cash",
        lines: [
          // A1-T: pagos creados antes de cambiar el día de pago traen su fecha vieja.
          line({ settlementId: "s-c1", status: "approved", estimatedNet: 1500.255, payRunDate: "2026-12-06" }),
          line({ settlementId: "s-c2", status: "approved", estimatedNet: 1000, payRunDate: "2026-12-06" }),
        ],
      }),
      operator("d", { lines: [line({ settlementId: "s-d", status: "disbursed" })] }),
    ]);
    expect(stages.toWrite).toEqual(["a"]);
    expect(stages.toApprove).toEqual(["s-b"]);
    expect(stages.toRegister).toEqual([
      {
        employeeId: "c",
        employeeFullName: "Operador c",
        paymentMethod: "cash",
        settlementIds: ["s-c1", "s-c2"],
        payRunDates: ["2026-12-06"],
        total: 2500.26,
      },
    ]);
    expect(stages.paidCount).toBe(1);
  });
});

describe("buildPayRunView · el anticipo mostrado es el que se descuenta (QA-16 / QA-12)", () => {
  const OLD = { periodStart: "2026-11-01", periodEnd: "2026-11-15", isArrears: true };
  const RECENT = { periodStart: "2026-11-16", periodEnd: "2026-11-30" };
  const noRule = { code: "missing_ack_no_rule", message: "sin regla" } as const;
  const exceeds = { code: "deductions_exceed_capacity", message: "no cabe" } as const;
  const openAdvance = { code: "open_advance", message: "abierto" } as const;

  function advance(id: string, balance: number, cap: number | null = null): DriverAdvance {
    return {
      id,
      tenantId: "t",
      folio: id,
      employeeId: "e",
      tripId: null,
      amount: balance,
      balanceRemaining: balance,
      reservedAmount: 0,
      availableBalance: balance,
      currency: "MXN",
      category: "loan",
      status: "disbursed",
      disbursedAt: "2026-11-01T00:00:00.000Z",
      paymentMethod: "cash",
      bankReference: null,
      notes: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
      periodDeductionCap: cap,
    };
  }

  /** Operador como lo manda el API: grupo y neto antes del anticipo. */
  function apiOperator(lines: PayRunLine[], suggested: number): PayRunOperator {
    const blocked = lines.find((l) => l.effect === "blocking" || l.primaryReason === "no_payable_template");
    return operator("e", {
      group: blocked ? "attention" : "ready",
      primaryReason: blocked?.primaryReason ?? null,
      lines,
      arrearsPeriods: lines.filter((l) => l.isArrears).length,
      estimatedNet: lines
        .filter((l) => l.effect !== "excluded")
        .reduce((sum, l) => sum + (l.estimatedNet ?? 0), 0),
      suggestedAdvanceDeduction: suggested,
    });
  }

  function blocked(net: number, reasons: PayRunLine["warnings"], period = RECENT): PayRunLine {
    return line({
      ...period,
      estimatedNet: net,
      effect: "blocking",
      primaryReason: reasons[0]!.code,
      warnings: [openAdvance, ...reasons],
    });
  }

  const ok = (net: number, period = RECENT) =>
    line({ ...period, estimatedNet: net, warnings: [openAdvance] });

  const NO_RULE_ACK: PayRunAcknowledgement = { employeeId: "e", acknowledgeNoRuleTrips: true };

  function evaluate(
    op: PayRunOperator,
    advances: DriverAdvance[] | PayRunAdvancesSource,
    ack?: PayRunAcknowledgement,
  ) {
    const view = buildPayRunView(
      detail({ [op.group]: [op] }),
      ack ? new Map([["e", ack]]) : new Map(),
      Array.isArray(advances) ? { status: "ready", advances } : advances,
    );
    const group = view.groups.ready.length > 0 ? "ready" : "attention";
    const row = view.groups[group][0]!;
    return {
      group,
      row,
      net: row.estimatedNet,
      lineNets: row.lines.map((l) => l.estimatedNet),
      sent: payRunAdvancesToApply(view.groups.ready).map((a) => [a.advanceId, a.amountToDeduct]),
      totals: payRunCutTotals([...view.groups.attention, ...view.groups.ready]),
    };
  }

  const chico = apiOperator([blocked(300, [noRule, exceeds])], 800);

  it.each([
    ["CA-1: viajes confirmados y no cabe", chico, [advance("a", 800)], NO_RULE_ACK, "attention", 0, []],
    ["CA-2: repartió $100", chico, [advance("a", 800, 100)], NO_RULE_ACK, "ready", 200, [["a", 100]]],
    ["CA-3: repartió antes de confirmar", chico, [advance("a", 800, 100)], undefined, "attention", 200, []],
    ["CA-4: repartió todo el pago", chico, [advance("a", 800, 300)], NO_RULE_ACK, "ready", 0, [["a", 300]]],
    [
      "CA-5: con atrasos, el reciente no alcanza",
      apiOperator([ok(6000, OLD), ok(6000, { periodStart: "2026-10-16", periodEnd: "2026-10-31" }), blocked(300, [exceeds])], 300),
      [advance("a", 800)], undefined, "attention", 12000, [],
    ],
    [
      "CA-5: con atrasos, tras repartir $100",
      apiOperator([ok(6000, OLD), ok(6000, { periodStart: "2026-10-16", periodEnd: "2026-10-31" }), ok(300)], 100),
      [advance("a", 800, 100)], undefined, "ready", 12200, [["a", 100]],
    ],
    [
      "CA-6: la línea vieja marcada no detiene",
      apiOperator([blocked(500, [exceeds], OLD), ok(6000)], 800),
      [advance("a", 800)], undefined, "ready", 5700, [["a", 800]],
    ],
    ["CA-7: dos anticipos, descuenta el mayor", apiOperator([ok(5000)], 1300), [advance("b", 500), advance("a", 800)], undefined, "ready", 4200, [["a", 800]]],
    ["CA-8: la suma no cabe, el mayor sí", apiOperator([blocked(1000, [exceeds])], 1000), [advance("a", 800), advance("b", 500)], undefined, "ready", 200, [["a", 800]]],
    ["CA-9: el mayor no cabe", apiOperator([blocked(1000, [exceeds])], 1000), [advance("a", 2000), advance("b", 1500)], undefined, "attention", 0, []],
    ["CA-9: repartió $400 del mayor", apiOperator([blocked(1000, [exceeds])], 1000), [advance("a", 2000, 400), advance("b", 1500)], undefined, "ready", 600, [["a", 400]]],
    ["CA-10: tope por corte", apiOperator([ok(5000)], 900), [advance("a", 2000, 400), advance("b", 500)], undefined, "ready", 4600, [["a", 400]]],
    ["CA-11: anticipo igual al pago", apiOperator([ok(800)], 800), [advance("a", 800)], undefined, "ready", 0, [["a", 800]]],
    ["CA-12: falló la carga", apiOperator([ok(5000)], 800), { status: "error" } as const, undefined, "attention", 5000, []],
    [
      "CA-14 y T6: destino con folio conserva su neto",
      apiOperator([ok(6000, OLD), line({ ...RECENT, estimatedNet: 5200, settlementId: "s-1", status: "approved", effect: "created" })], 0),
      [advance("a", 800)], undefined, "ready", 11200, [],
    ],
    [
      "T3: atraso confirmado y periodo actual sin nada que pagar",
      apiOperator([
        blocked(4000, [noRule], OLD),
        line({ ...RECENT, estimatedNet: 0, effect: "excluded", primaryReason: "nothing_to_pay", warnings: [{ code: "nothing_to_pay", message: "nada" }, exceeds] }),
      ], 800),
      [advance("a", 800)], NO_RULE_ACK, "ready", 3200, [["a", 800]],
    ],
    [
      "CA-16: reembolso sin destinatario sigue deteniendo",
      apiOperator([blocked(5000, [noRule, { code: "reimbursement_payee_required", message: "sin destinatario" }])], 800),
      [advance("a", 800)], NO_RULE_ACK, "attention", 4200, [],
    ],
    [
      "T2: la confirmación sin regla no cubre un viaje sin km",
      apiOperator([blocked(5000, [noRule, { code: "missing_ack_zero_km", message: "sin km" }])], 800),
      [advance("a", 800)], NO_RULE_ACK, "attention", 4200, [],
    ],
  ])("%s", (_name, op, advances, ack, group, net, sent) => {
    const result = evaluate(op, advances, ack);
    expect({ group: result.group, net: result.net, sent: result.sent }).toEqual({ group, net, sent });
  });

  it("el descuento va una sola vez y solo al pago destino", () => {
    const op = apiOperator([ok(6000, OLD), ok(6000)], 800);
    expect(evaluate(op, [advance("a", 800)]).lineNets).toEqual([6000, 5200]);
    // Se parte siempre del detalle original.
    expect(op.lines.map((l) => l.estimatedNet)).toEqual([6000, 6000]);
  });

  it("CA-15: viajes sin regla y sin km se confirman juntos", () => {
    const op = apiOperator([blocked(5000, [noRule, { code: "missing_ack_zero_km", message: "sin km" }])], 0);
    const { row } = evaluate(op, []);
    expect(pendingAckCodes(row)).toEqual(["missing_ack_no_rule", "missing_ack_zero_km"]);
    expect(
      evaluate(op, [], buildAcknowledgement("e", pendingAckCodes(row))).group,
    ).toBe("ready");
  });

  it("CA-13: cargando conserva el grupo del API y no da totales", () => {
    const result = evaluate(apiOperator([ok(5000)], 1300), { status: "loading" });
    expect(result.group).toBe("ready");
    expect(result.sent).toEqual([]);
    expect(result.totals.calculating).toBe(true);
  });

  it("los totales suman las filas: sin los no cargados y sin contar lo que falta repartir", () => {
    expect(evaluate(apiOperator([ok(5000)], 1300), [advance("a", 800)]).totals).toMatchObject({
      toPay: { bank_transfer: 4200, cash: 0, total: 4200 },
      deductions: 800,
      toSplitCount: 0,
    });
    expect(evaluate(chico, [advance("a", 800)]).totals).toMatchObject({
      toPay: { total: 0 },
      deductions: 0,
      toSplitCount: 1,
    });
    expect(evaluate(apiOperator([ok(5000)], 800), { status: "error" }).totals).toMatchObject({
      toPay: { total: 0 },
      unavailableCount: 1,
    });
  });

  it("no se crea pago para una línea excluida, aunque no tenga folio", () => {
    const op = apiOperator([
      line({ ...OLD, settlementId: "s-1", effect: "created", status: "approved" }),
      line({ ...RECENT, effect: "excluded", primaryReason: "nothing_to_pay" }),
    ], 0);
    expect(operatorsToWrite([op])).toEqual([]);
  });
});

describe("payRunGroups · QA-37: falta «Pagos en el sistema desde»", () => {
  const late = line({
    periodStart: "2026-11-23",
    periodEnd: "2026-11-29",
    isArrears: true,
    needsStartDate: true,
    estimatedNet: 700,
  });

  it("cuenta los atrasos de «Revisa» y «Entran», no los excluidos", () => {
    const run = detail({
      attention: [operator("a", { group: "attention", lines: [late, line()] })],
      ready: [operator("b", { lines: [late] })],
      excluded: [operator("c", { group: "excluded", lines: [late] })],
    });
    expect(payRunStartDateArrears(run)).toEqual({ count: 2, total: 1400 });
  });

  it("con una fecha, el periodo cuenta completo si termina ese día o después", () => {
    const run = detail({ ready: [operator("b", { lines: [late] })] });
    expect(payRunStartDateArrears(run, "2026-11-29").count).toBe(1);
    expect(payRunStartDateArrears(run, "2026-11-30")).toEqual({ count: 0, total: 0 });
  });

  it("sin monto si alguno no se pudo calcular", () => {
    const run = detail({
      ready: [operator("b", { lines: [late, { ...late, estimatedNet: null }] })],
    });
    expect(payRunStartDateArrears(run)).toEqual({ count: 2, total: null });
  });

  it("solo bloquea lo que se va a crear, y nunca con un API anterior", () => {
    expect(needsStartDateToWrite([operator("b", { lines: [late, line()] })])).toBe(true);
    expect(needsStartDateToWrite([operator("b", { lines: [{ ...late, settlementId: "s" }] })])).toBe(false);
    expect(needsStartDateToWrite([operator("b", { lines: [{ ...late, effect: "excluded" }] })])).toBe(false);
    expect(needsStartDateToWrite([operator("b", { lines: [line({ isArrears: true })] })])).toBe(false);
  });
});

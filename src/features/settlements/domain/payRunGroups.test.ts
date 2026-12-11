import { describe, expect, it } from "vitest";
import type { PayRunDetail, PayRunLine, PayRunOperator } from "./payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "./payRun";
import {
  ackCodesToConfirm,
  acknowledgementsFor,
  blockingReasons,
  buildAcknowledgement,
  buildPayRunView,
  operatorsToWrite,
  payRunStages,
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

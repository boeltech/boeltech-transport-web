import { describe, expect, it } from "vitest";
import type { PayRunSummary, PayRunToCreate } from "../../domain/payRun";
import {
  pickArmCutPayRun,
  pickRegisterPayRun,
  resolveClosedPeriodBanner,
} from "./closedPeriodBanner";

const toCreate: PayRunToCreate = {
  operatorsCount: 2,
  paymentsCount: 5,
  arrearsPaymentsCount: 3,
  estimatedTotal: 24_500,
  unknownAmountCount: 0,
  needsStartDate: false,
};

function run(overrides: Partial<PayRunSummary> = {}): PayRunSummary {
  return {
    salaryPeriod: "weekly",
    payDate: "2026-12-22",
    payDateSource: "configured",
    currentPeriod: { periodStart: "2026-12-14", periodEnd: "2026-12-20" },
    daysToPay: -2,
    operatorsCount: 7,
    attentionCount: 0,
    estimatedTotal: 90_000,
    state: "to_review",
    nextPayDate: "2026-12-29",
    toCreate,
    ...overrides,
  };
}

describe("corte de los pagos por registrar", () => {
  const weekly = run({ toCreate: { ...toCreate, paymentsCount: 0 } });
  const biweekly = run({
    salaryPeriod: "biweekly",
    payDate: "2026-12-17",
    currentPeriod: { periodStart: "2026-12-01", periodEnd: "2026-12-15" },
  });
  const week = { periodStart: "2026-12-14", periodEnd: "2026-12-20" };
  const fortnight = { periodStart: "2026-12-01", periodEnd: "2026-12-15" };

  it("usa el corte del mismo ritmo, aunque el pendiente sea de otro", () => {
    expect(pickArmCutPayRun([weekly, biweekly])).toBe(biweekly);
    expect(pickRegisterPayRun([weekly, biweekly], [week])).toBe(weekly);
    expect(pickRegisterPayRun([weekly, biweekly], [fortnight])).toBe(biweekly);
  });

  it("sin un solo corte no cita ninguno", () => {
    expect(pickRegisterPayRun([weekly, biweekly], [week, fortnight])).toBeNull();
    expect(pickRegisterPayRun([weekly], [fortnight])).toBeNull();
    expect(
      pickRegisterPayRun([weekly], [{ periodStart: "2026-12-21", periodEnd: "2026-12-27" }]),
    ).toBeNull();
    expect(pickRegisterPayRun([weekly], [])).toBeNull();
  });
});

describe("aviso del corte por armar", () => {
  it("anuncia el corte que abre el botón y solo lo que falta crear", () => {
    const payRuns = [run()];
    const model = resolveClosedPeriodBanner(payRuns);

    expect(model).toEqual({
      salaryPeriod: "weekly",
      periodStart: "2026-12-14",
      periodEnd: "2026-12-20",
      operatorCount: 2,
      arrearsPaymentsCount: 3,
      estimatedAmount: 24_500,
      unknownAmountCount: 0,
      needsStartDate: false,
      otherPendingPeriods: [],
      daysToPay: -2,
      payDate: "2026-12-22",
    });
    expect(pickArmCutPayRun(payRuns)?.currentPeriod.periodStart).toBe(
      model?.periodStart,
    );
  });

  it("sin pagos por crear no hay aviso, aunque el corte ya tenga operadores", () => {
    const paid = run({ toCreate: { ...toCreate, operatorsCount: 0, paymentsCount: 0 } });
    expect(resolveClosedPeriodBanner([paid])).toBeNull();
    expect(pickArmCutPayRun([paid])).toBeNull();
    expect(resolveClosedPeriodBanner([])).toBeNull();
  });

  it("con el API anterior (sin `toCreate`) no hay aviso", () => {
    expect(resolveClosedPeriodBanner([run({ toCreate: undefined })])).toBeNull();
  });

  it("elige el día de pago más antiguo y, en empate, semanal; avisa del otro ritmo", () => {
    const biweekly = run({ salaryPeriod: "biweekly", payDate: "2026-12-16" });
    expect(pickArmCutPayRun([run(), biweekly])?.salaryPeriod).toBe("biweekly");

    const sameDay = run({ salaryPeriod: "biweekly" });
    expect(pickArmCutPayRun([sameDay, run()])?.salaryPeriod).toBe("weekly");
    expect(
      resolveClosedPeriodBanner([sameDay, run()])?.otherPendingPeriods,
    ).toEqual(["biweekly"]);
  });

  it("PM-01: no publica Estimado $0.00", () => {
    expect(
      resolveClosedPeriodBanner([
        run({ toCreate: { ...toCreate, estimatedTotal: 0, unknownAmountCount: 5 } }),
      ])?.estimatedAmount,
    ).toBeNull();
  });
});

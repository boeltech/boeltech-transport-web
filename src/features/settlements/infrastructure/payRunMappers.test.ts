import { describe, expect, it } from "vitest";
import {
  mapPayRunDetail,
  mapPayRunHistoryRow,
  mapPayRunWriteResult,
} from "./payRunMappers";

describe("payRunMappers (F6)", () => {
  it("corrida: operador con 3 semanas = 3 líneas con monto; acciones y totales por método", () => {
    const run = mapPayRunDetail({
      salary_period: "weekly",
      pay_date: "2026-12-11",
      pay_date_source: "configured",
      current_period: { period_start: "2026-11-30", period_end: "2026-12-06" },
      days_to_pay: -1,
      operators_count: 1,
      attention_count: 0,
      estimated_total: "16720.00",
      state: "to_review",
      next_pay_date: "2026-12-18",
      groups: {
        ready: [
          {
            employee_id: "emp-1",
            employee_full_name: "Juan Pérez Hernández",
            employment_type: "employee",
            salary_type: "weekly",
            payment_method: "bank_transfer",
            group: "ready",
            arrears_periods: 2,
            estimated_net: "16720.00",
            suggested_advance_deduction: 0,
            warnings: [],
            primary_reason: null,
            lines: [
              ["2026-11-16", "2026-11-22", "5120.00", true],
              ["2026-11-23", "2026-11-29", "5420.00", true],
              ["2026-11-30", "2026-12-06", "6180.00", false],
            ].map(([start, end, net, arrears]) => ({
              period_start: start as string,
              period_end: end as string,
              is_arrears: arrears as boolean,
              settlement_id: null,
              settlement_number: null,
              status: null,
              pay_run_date: null,
              estimated_net: net as string,
              estimated_gross: net as string,
              suggested_advance_deduction: null,
              trip_ids: ["t-1"],
              warnings: [],
              effect: "includable",
              primary_reason: null,
            })),
          },
        ],
      },
      totals: { bank_transfer: { operators_count: 1, estimated_total: 16720 } },
      actions: {
        single_step: { allowed: false, reason: "counterpart_available" },
        submit: { allowed: true, reason: null },
        approve: { allowed: false, reason: "missing_permission" },
        disburse: { allowed: true, reason: null, self_registered_count: 2 },
      },
    });

    expect(run.actions.disburse).toEqual({ allowed: true, reason: null, selfRegisteredCount: 2 });
    expect(run.daysToPay).toBe(-1);
    expect(run.estimatedTotal).toBe(16720);
    expect(run.groups.attention).toEqual([]);
    expect(run.groups.ready[0]!.lines.map((l) => l.estimatedNet)).toEqual([5120, 5420, 6180]);
    expect(run.groups.ready[0]!.arrearsPeriods).toBe(2);
    expect(run.groups.ready[0]!.templateName).toBeNull();
    expect(run.groups.ready[0]!.clabeLast4).toBeUndefined();
    expect(run.groups.ready[0]!.lines[0]).toMatchObject({
      templateName: null,
      templateVersion: null,
      previousTemplateName: null,
      previousTemplateVersion: null,
    });
    expect(run.totals.cash).toEqual({ operatorsCount: 0, estimatedTotal: 0 });
    expect(run.actions.singleStep).toEqual({ allowed: false, reason: "counterpart_available" });
  });

  it("QA-37: conserva ausente lo que un API anterior no manda y mapea lo nuevo", () => {
    const raw = {
      salary_period: "biweekly",
      pay_date: "2026-11-30",
      pay_date_source: "configured",
      current_period: { period_start: "2026-11-16", period_end: "2026-11-30" },
      days_to_pay: -5,
      operators_count: 1,
      attention_count: 0,
      estimated_total: 6000,
      state: "to_review",
      next_pay_date: "2026-12-15",
      totals: {},
      actions: {
        single_step: { allowed: true, reason: null },
        submit: { allowed: true, reason: null },
        approve: { allowed: false, reason: null },
        disburse: { allowed: false, reason: null },
      },
    };
    const line = {
      period_start: "2026-11-01",
      period_end: "2026-11-15",
      is_arrears: true,
      settlement_id: null,
      settlement_number: null,
      status: null,
      pay_run_date: null,
      estimated_net: "6000.00",
      estimated_gross: "6000.00",
      suggested_advance_deduction: null,
      trip_ids: [],
      warnings: [],
      effect: "includable",
      primary_reason: null,
    };
    const operator = {
      employee_id: "e",
      employee_full_name: "E",
      employment_type: "employee",
      salary_type: "biweekly",
      payment_method: "cash",
      group: "ready",
      arrears_periods: 1,
      estimated_net: 6000,
      suggested_advance_deduction: 0,
      warnings: [],
      primary_reason: null,
    };

    const before = mapPayRunDetail({ ...raw, groups: { ready: [{ ...operator, lines: [line] }] } });
    expect(before).not.toHaveProperty("payRunsStartDate");
    expect(before.groups.ready[0]!.lines[0]).not.toHaveProperty("needsStartDate");

    const after = mapPayRunDetail({
      ...raw,
      pay_runs_start_date: null,
      groups: { ready: [{ ...operator, lines: [{ ...line, needs_start_date: true }] }] },
    });
    expect(after.payRunsStartDate).toBeNull();
    expect(after.groups.ready[0]!.lines[0]!.needsStartDate).toBe(true);
  });

  it("QA-43: trips_before_start_date aditivo (ausente / null / con viajes)", () => {
    const raw = {
      salary_period: "biweekly",
      pay_date: "2026-12-02",
      pay_date_source: "configured",
      current_period: { period_start: "2026-11-16", period_end: "2026-11-30" },
      days_to_pay: 0,
      operators_count: 0,
      attention_count: 0,
      estimated_total: 0,
      state: "to_review",
      next_pay_date: "2026-12-17",
      groups: {},
      totals: {},
      actions: {
        single_step: { allowed: false, reason: null },
        submit: { allowed: false, reason: null },
        approve: { allowed: false, reason: null },
        disburse: { allowed: false, reason: null },
      },
    };
    expect(mapPayRunDetail(raw)).not.toHaveProperty("tripsBeforeStartDate");
    expect(
      mapPayRunDetail({ ...raw, trips_before_start_date: null }).tripsBeforeStartDate,
    ).toBeNull();
    expect(
      mapPayRunDetail({
        ...raw,
        trips_before_start_date: {
          trips_count: 3,
          operators: [
            { employee_id: "e", employee_full_name: "Raúl Dzib", employment_type: "permanent" },
          ],
        },
      }).tripsBeforeStartDate,
    ).toEqual({
      tripsCount: 3,
      operators: [{ employeeId: "e", employeeFullName: "Raúl Dzib", employmentType: "permanent" }],
    });
  });

  it("TB5-P3-4: mapea clabe_last4 aditivo (string / null)", () => {
    const withClabe = mapPayRunDetail({
      salary_period: "weekly",
      pay_date: "2026-12-11",
      pay_date_source: "configured",
      current_period: { period_start: "2026-11-30", period_end: "2026-12-06" },
      days_to_pay: 0,
      operators_count: 2,
      attention_count: 0,
      estimated_total: 1000,
      state: "to_review",
      next_pay_date: "2026-12-18",
      groups: {
        ready: [
          {
            employee_id: "emp-1",
            employee_full_name: "Ana",
            employment_type: "employee",
            salary_type: "weekly",
            payment_method: "bank_transfer",
            group: "ready",
            arrears_periods: 0,
            estimated_net: 500,
            suggested_advance_deduction: 0,
            warnings: [],
            primary_reason: null,
            clabe_last4: "4321",
            lines: [],
          },
          {
            employee_id: "emp-2",
            employee_full_name: "Beto",
            employment_type: "employee",
            salary_type: "weekly",
            payment_method: "cash",
            group: "ready",
            arrears_periods: 0,
            estimated_net: 500,
            suggested_advance_deduction: 0,
            warnings: [],
            primary_reason: null,
            clabe_last4: null,
            lines: [],
          },
        ],
      },
      totals: {},
      actions: {
        single_step: { allowed: false, reason: null },
        submit: { allowed: true, reason: null },
        approve: { allowed: false, reason: null },
        disburse: { allowed: true, reason: null },
      },
    });
    expect(withClabe.groups.ready[0]!.clabeLast4).toBe("4321");
    expect(withClabe.groups.ready[1]!.clabeLast4).toBeNull();
  });

  it("TB3R2-P3-5: mapea template_name / previous_template_* en operador y línea", () => {
    const run = mapPayRunDetail({
      salary_period: "weekly",
      pay_date: "2026-12-11",
      pay_date_source: "configured",
      current_period: { period_start: "2026-11-30", period_end: "2026-12-06" },
      days_to_pay: 0,
      operators_count: 1,
      attention_count: 0,
      estimated_total: 1000,
      state: "to_review",
      next_pay_date: "2026-12-18",
      groups: {
        ready: [
          {
            employee_id: "emp-1",
            employee_full_name: "Luis",
            employment_type: "employee",
            salary_type: "weekly",
            payment_method: "bank_transfer",
            group: "ready",
            arrears_periods: 0,
            estimated_net: 1000,
            suggested_advance_deduction: 0,
            warnings: [],
            primary_reason: null,
            template_name: "Foráneo estándar",
            template_version: 2,
            previous_template_name: "Foráneo",
            previous_template_version: 1,
            lines: [
              {
                period_start: "2026-11-30",
                period_end: "2026-12-06",
                is_arrears: false,
                settlement_id: null,
                settlement_number: null,
                status: null,
                pay_run_date: null,
                estimated_net: 1000,
                estimated_gross: 1000,
                suggested_advance_deduction: null,
                trip_ids: ["t-1"],
                warnings: [],
                effect: "includable",
                primary_reason: null,
                template_name: "Foráneo estándar",
                template_version: "2",
                previous_template_name: "Foráneo",
                previous_template_version: "1",
              },
            ],
          },
        ],
      },
      totals: { bank_transfer: { operators_count: 1, estimated_total: 1000 } },
      actions: {
        single_step: { allowed: true, reason: null },
        submit: { allowed: true, reason: null },
        approve: { allowed: false, reason: null },
        disburse: { allowed: false, reason: null },
      },
    });

    expect(run.groups.ready[0]).toMatchObject({
      templateName: "Foráneo estándar",
      templateVersion: 2,
      previousTemplateName: "Foráneo",
      previousTemplateVersion: 1,
    });
    expect(run.groups.ready[0]!.lines[0]).toMatchObject({
      templateName: "Foráneo estándar",
      templateVersion: 2,
      previousTemplateName: "Foráneo",
      previousTemplateVersion: 1,
    });
  });

  it("escritura: listos para registrar y omitidos con su frase", () => {
    const result = mapPayRunWriteResult(
      {
        created: [],
        existing: [],
        omitted: [
          {
            employee_id: "emp-2",
            period_start: null,
            period_end: null,
            reason_code: "no_payable_template",
            message: "Sin tarifa",
          },
        ],
        ready_to_register: [
          {
            employee_id: "emp-1",
            period_start: "2026-11-30",
            period_end: "2026-12-06",
            settlement_id: "s-1",
            settlement_number: "LIQ-1",
            status: "approved",
            net_amount: "6180.00",
          },
        ],
        idempotent_replay: false,
      },
      "1 pago listo",
    );
    expect(result.readyToRegister[0]).toMatchObject({ settlementId: "s-1", netAmount: 6180 });
    expect(result.omitted[0]).toMatchObject({ reasonCode: "no_payable_template", message: "Sin tarifa" });
    expect(result.message).toBe("1 pago listo");
  });

  it("TB4-P3-2: history mapea period_start/end ancla del corte", () => {
    expect(
      mapPayRunHistoryRow({
        salary_period: "weekly",
        pay_date: "2026-11-30",
        period_start: "2026-11-23",
        period_end: "2026-11-29",
        operators_count: 34,
        settlements_count: 34,
        total_net: "402915.00",
        paid_total: "402915.00",
        paid_on: "2026-11-30",
        days_late: 0,
        state: "paid",
      }),
    ).toMatchObject({
      salaryPeriod: "weekly",
      payDate: "2026-11-30",
      periodStart: "2026-11-23",
      periodEnd: "2026-11-29",
      operatorsCount: 34,
      paidTotal: 402915,
      state: "paid",
    });
  });

  it("ST-17: el historial trae lo pagado; con el API anterior queda ausente", () => {
    const raw = {
      operators_count: 33,
      settlements_count: 42,
      paid_count: 30,
      paid_operators_count: 25,
    } as unknown as Parameters<typeof mapPayRunHistoryRow>[0];
    expect(mapPayRunHistoryRow(raw)).toMatchObject({ paidCount: 30, paidOperatorsCount: 25 });
    const old = mapPayRunHistoryRow({ ...raw, paid_count: undefined, paid_operators_count: undefined });
    expect(old).not.toHaveProperty("paidCount");
    expect(old).not.toHaveProperty("paidOperatorsCount");
  });

  it("ST-10 y ST-16: viajes por línea y próximo pago; null no es lo mismo que ausente", () => {
    const map = (operator: object, line: object) => {
      const run = mapPayRunDetail({
        salary_period: "weekly",
        current_period: { period_start: "2026-12-14", period_end: "2026-12-20" },
        groups: { ready: [{ employee_id: "e", lines: [line], ...operator }] },
      } as unknown as Parameters<typeof mapPayRunDetail>[0]);
      return run.groups.ready[0]!;
    };
    const full = map({ next_pay_date: "2026-12-28" }, { trips_count: 2 });
    expect(full.nextPayDate).toBe("2026-12-28");
    expect(full.lines[0]!.tripsCount).toBe(2);
    const none = map({ next_pay_date: null }, { trips_count: null });
    expect(none.nextPayDate).toBeNull();
    expect(none.lines[0]!.tripsCount).toBeNull();
    const old = map({}, {});
    expect(old).not.toHaveProperty("nextPayDate");
    expect(old.lines[0]).not.toHaveProperty("tripsCount");
  });

  it("la línea dice qué pago corrige cada ajuste que suma", () => {
    const run = mapPayRunDetail({
      salary_period: "weekly",
      current_period: { period_start: "2026-12-14", period_end: "2026-12-20" },
      groups: {
        ready: [
          {
            employee_id: "emp-1",
            lines: [
              {
                period_start: "2026-12-14",
                period_end: "2026-12-20",
                adjustment_credits: [
                  {
                    adjustment_id: "adj-1",
                    settlement_number: "LIQ-9",
                    adjusts: { id: "set-1", settlement_number: "LIQ-1" },
                    amount: "80.00",
                  },
                ],
              },
            ],
          },
        ],
      },
    } as unknown as Parameters<typeof mapPayRunDetail>[0]);
    expect(run.groups.ready[0]!.lines[0]!.adjustmentCredits).toEqual([
      {
        id: "adj-1",
        settlementNumber: "LIQ-9",
        adjusts: { id: "set-1", settlementNumber: "LIQ-1" },
        amount: 80,
      },
    ]);
  });
});

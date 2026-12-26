import { describe, expect, it } from "vitest";
import {
  mapAdvance,
  mapAdvancePeriodDeductionPlan,
  mapNavBadgesResponse,
  mapWorkbenchResponse,
} from "./mappers";

describe("F4 workbench / nav-badges / P10 mappers", () => {
  it("maps summary KPIs and aging", () => {
    const data = mapWorkbenchResponse({
      summary: {
        pending: 1,
        draft: 1,
        approval: 2,
        payable: 3,
        closed: 4,
        open_advances: 5,
        approval_aging_days_max: 2,
        advances_deductible_estimate: 18_500,
        kpis: {
          to_arm: { count: 1, amount: 2500 },
          in_review: { count: 1, amount: 12_500 },
          in_approval: { count: 2, amount: 142_300 },
          authorized_unpaid: { count: 3, amount: 96_400 },
          paid: { count: 4, amount: 55_000 },
          advances_to_deduct: { count: 5, amount: 18_500 },
        },
      },
      backlog: [],
    });

    expect(data.summary.approvalAgingDaysMax).toBe(2);
    expect(data.summary.advancesDeductibleEstimate).toBe(18_500);
    expect(data.summary.kpis).toEqual({
      toArm: { count: 1, amount: 2500 },
      inReview: { count: 1, amount: 12_500 },
      inApproval: { count: 2, amount: 142_300 },
      authorizedUnpaid: { count: 3, amount: 96_400 },
      paid: { count: 4, amount: 55_000 },
      advancesToDeduct: { count: 5, amount: 18_500 },
    });
  });

  it("TB2-P3-1: omite inReview/paid si el API aún no los manda", () => {
    const data = mapWorkbenchResponse({
      summary: {
        pending: 1,
        draft: 2,
        approval: 0,
        payable: 0,
        closed: 3,
        open_advances: 0,
        kpis: {
          to_arm: { count: 1, amount: 100 },
          in_approval: { count: 0, amount: 0 },
          authorized_unpaid: { count: 0, amount: 0 },
          advances_to_deduct: { count: 0, amount: 0 },
        },
      },
      backlog: [],
    });

    expect(data.summary.kpis).toEqual({
      toArm: { count: 1, amount: 100 },
      inApproval: { count: 0, amount: 0 },
      authorizedUnpaid: { count: 0, amount: 0 },
      advancesToDeduct: { count: 0, amount: 0 },
    });
    expect(data.summary.kpis).not.toHaveProperty("inReview");
    expect(data.summary.kpis).not.toHaveProperty("paid");
  });

  it("maps nav badges", () => {
    expect(mapNavBadgesResponse({ payments: 38, advances: 4 })).toEqual({
      payments: 38,
      advances: 4,
    });
  });

  it("maps period deduction plan and advance cap", () => {
    expect(
      mapAdvancePeriodDeductionPlan({
        advance_id: "a1",
        amount_per_period: 1000,
        available_balance: 4500,
        projected_periods_estimate: 5,
      }),
    ).toEqual({
      advanceId: "a1",
      amountPerPeriod: 1000,
      availableBalance: 4500,
      projectedPeriodsEstimate: 5,
    });

    const advance = mapAdvance({
      id: "a1",
      tenant_id: "t1",
      folio: "ANT-1",
      employee_id: "e1",
      trip_id: null,
      amount: 4500,
      balance_remaining: 4500,
      currency: "MXN",
      category: "cash_advance",
      status: "disbursed",
      disbursed_at: "2026-11-01T00:00:00.000Z",
      payment_method: "cash",
      bank_reference: null,
      notes: null,
      period_deduction_cap: 1000,
      created_at: "2026-11-01T00:00:00.000Z",
      updated_at: "2026-11-01T00:00:00.000Z",
    });
    expect(advance.periodDeductionCap).toBe(1000);
  });

  it("fila fuera del corte: motivo, folio que cubre el periodo y estado del estimado", () => {
    const raw = {
      employee_id: "e1",
      employee_full_name: "Ana",
      period_start: "2026-12-07",
      period_end: "2026-12-13",
      pending_trips_count: 1,
      oldest_trip_age_days: 12,
      row_type: "trips_pending",
    };
    const { backlog, summary } = mapWorkbenchResponse({
      summary: { rejected_covered: 2 },
      backlog: [
        {
          ...raw,
          row_group: "out_of_cycle",
          out_of_cycle_reason: "period_already_settled",
          salary_period: "weekly",
          is_arrears: false,
          covered_by_settlement: {
            id: "s9",
            settlement_number: "LIQ-9",
            status: "disbursed",
          },
          estimate_status: "calculated",
        },
        raw,
      ],
    });
    expect(summary.rejectedCovered).toBe(2);
    expect(backlog[0]).toMatchObject({
      rowGroup: "out_of_cycle",
      outOfCycleReason: "period_already_settled",
      salaryPeriod: "weekly",
      isArrears: false,
      coveredBySettlement: { id: "s9", settlementNumber: "LIQ-9", status: "disbursed" },
      estimateStatus: "calculated",
    });
    // API anterior: sin campos nuevos la fila se trata como del corte.
    expect(backlog[1]?.rowGroup).toBeUndefined();
    expect(backlog[1]?.coveredBySettlement).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import type { SettlementBacklogRow } from "../../domain/entities";
import {
  countBacklogRhythms,
  groupSettlementBacklog,
  inferBacklogRhythm,
  resolveBacklogRhythm,
} from "./groupSettlementBacklog";

function row(
  employeeId: string,
  periodStart: string,
  periodEnd: string,
  estimatedNetAmount: number | null,
): SettlementBacklogRow {
  return {
    employeeId,
    employeeFullName: employeeId,
    branchId: null,
    branchName: null,
    periodStart,
    periodEnd,
    pendingTripsCount: 1,
    oldestTripAgeDays: 1,
    estimatedNetAmount,
    rowType: "trips_pending",
    warnings: [],
    periodOverlap: null,
  };
}

describe("groupSettlementBacklog", () => {
  it("infiere semanal y quincenal por duración", () => {
    expect(
      inferBacklogRhythm(row("e1", "2026-11-16", "2026-11-22", 100)),
    ).toBe("weekly");
    expect(
      inferBacklogRhythm(row("e2", "2026-11-16", "2026-11-30", 100)),
    ).toBe("biweekly");
  });

  it("agrupa por operador, suma estimados y ordena atrasados primero", () => {
    const rows = [
      row("actual", "2026-11-30", "2026-12-06", 500),
      row("atrasado", "2026-11-16", "2026-11-22", 700),
      row("atrasado", "2026-11-23", "2026-11-29", 800),
      row("atrasado", "2026-11-30", "2026-12-06", 900),
    ];

    const groups = groupSettlementBacklog(rows, "weekly");

    expect(groups.map((group) => group.employeeId)).toEqual([
      "atrasado",
      "actual",
    ]);
    expect(groups[0]).toMatchObject({
      periodCount: 3,
      arrearsPeriods: 2,
      oldestPeriodStart: "2026-11-16",
      latestPeriodEnd: "2026-12-06",
      estimatedNetAmount: 2_400,
    });
    expect(countBacklogRhythms(rows)).toEqual({
      weekly: 2,
      biweekly: 0,
      monthly: 0,
    });
  });

  it("no publica un total parcial si algún periodo no tiene estimado", () => {
    const groups = groupSettlementBacklog(
      [
        row("e1", "2026-11-16", "2026-11-22", 500),
        row("e1", "2026-11-23", "2026-11-29", null),
      ],
      "weekly",
    );

    expect(groups[0]?.estimatedNetAmount).toBeNull();
  });

  it("el ritmo del API manda sobre los días del periodo", () => {
    expect(
      inferBacklogRhythm({
        ...row("e1", "2026-11-01", "2026-11-30", 100),
        salaryPeriod: "monthly",
      }),
    ).toBe("monthly");
    expect(resolveBacklogRhythm({ weekly: 0, biweekly: 0, monthly: 1 })).toBe(
      "monthly",
    );
  });

  it("atrasos según el API: también cuenta si la última semana ya no se debe", () => {
    const [group] = groupSettlementBacklog(
      [
        { ...row("e1", "2026-11-30", "2026-12-06", 500), rowGroup: "cut", isArrears: true },
        { ...row("e1", "2026-12-07", "2026-12-13", 500), rowGroup: "cut", isArrears: true },
      ],
      "weekly",
    );
    expect(group).toMatchObject({ periodCount: 2, arrearsPeriods: 2 });
  });

  it("separa lo que el corte no toma y deja fuera el periodo en curso", () => {
    const rows: SettlementBacklogRow[] = [
      { ...row("e1", "2026-12-14", "2026-12-20", 500), rowGroup: "cut", isArrears: false },
      {
        ...row("e1", "2026-12-07", "2026-12-13", 300),
        rowGroup: "out_of_cycle",
        outOfCycleReason: "period_already_settled",
      },
      {
        ...row("e1", "2026-09-07", "2026-09-13", null),
        rowGroup: "out_of_cycle",
        outOfCycleReason: "before_start_date",
        estimateStatus: "not_estimated",
      },
      { ...row("e1", "2026-12-21", "2026-12-27", 900), rowGroup: "open_period" },
      { ...row("e2", "2026-12-21", "2026-12-27", 900), rowGroup: "open_period" },
    ];
    const groups = groupSettlementBacklog(rows, "weekly");

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      periodCount: 1,
      arrearsPeriods: 0,
      estimatedNetAmount: 800,
    });
    expect(groups[0]?.outOfCycleRows).toHaveLength(2);
    expect(countBacklogRhythms(rows).weekly).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import type { SettlementBacklogRow } from "../../domain/entities";
import {
  countBacklogRhythms,
  groupSettlementBacklog,
  inferBacklogRhythm,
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
});

import type { SettlementBacklogRow } from "../../domain/entities";

export type BacklogRhythm = "weekly" | "biweekly";

export interface SettlementBacklogOperatorGroup {
  readonly employeeId: string;
  readonly employeeFullName: string;
  readonly rows: readonly SettlementBacklogRow[];
  readonly periodCount: number;
  readonly arrearsPeriods: number;
  readonly oldestPeriodStart: string;
  readonly latestPeriodEnd: string;
  readonly estimatedNetAmount: number | null;
}

function inclusiveDays(start: string, end: string): number {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 7;
  return Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
}

/** Sin salaryPeriod en backlog, 7/8 días = semanal; periodos mayores = quincenal. */
export function inferBacklogRhythm(
  row: Pick<SettlementBacklogRow, "periodStart" | "periodEnd">,
): BacklogRhythm {
  return inclusiveDays(row.periodStart, row.periodEnd) <= 8
    ? "weekly"
    : "biweekly";
}

export function countBacklogRhythms(
  rows: readonly SettlementBacklogRow[],
): Record<BacklogRhythm, number> {
  const employees = {
    weekly: new Set<string>(),
    biweekly: new Set<string>(),
  };
  for (const row of rows) {
    employees[inferBacklogRhythm(row)].add(row.employeeId);
  }
  return {
    weekly: employees.weekly.size,
    biweekly: employees.biweekly.size,
  };
}

/**
 * TB2-P3-3: una fila por operador dentro del ritmo. Los operadores con deuda de
 * más de un periodo aparecen primero; entre ellos, la deuda más antigua primero.
 */
export function groupSettlementBacklog(
  rows: readonly SettlementBacklogRow[],
  rhythm: BacklogRhythm,
): SettlementBacklogOperatorGroup[] {
  const byEmployee = new Map<string, SettlementBacklogRow[]>();

  for (const row of rows) {
    if (inferBacklogRhythm(row) !== rhythm) continue;
    const current = byEmployee.get(row.employeeId) ?? [];
    current.push(row);
    byEmployee.set(row.employeeId, current);
  }

  return [...byEmployee.values()]
    .map((employeeRows) => {
      const sorted = [...employeeRows].sort((a, b) =>
        a.periodStart.localeCompare(b.periodStart),
      );
      const hasUnknownEstimate = sorted.some(
        (row) => row.estimatedNetAmount == null,
      );
      return {
        employeeId: sorted[0]!.employeeId,
        employeeFullName: sorted[0]!.employeeFullName,
        rows: sorted,
        periodCount: sorted.length,
        arrearsPeriods: Math.max(0, sorted.length - 1),
        oldestPeriodStart: sorted[0]!.periodStart,
        latestPeriodEnd: sorted[sorted.length - 1]!.periodEnd,
        estimatedNetAmount: hasUnknownEstimate
          ? null
          : Math.round(
              sorted.reduce(
                (sum, row) => sum + (row.estimatedNetAmount ?? 0),
                0,
              ) * 100,
            ) / 100,
      };
    })
    .sort((a, b) => {
      const arrearsOrder =
        Number(b.arrearsPeriods > 0) - Number(a.arrearsPeriods > 0);
      if (arrearsOrder !== 0) return arrearsOrder;
      if (a.arrearsPeriods !== b.arrearsPeriods) {
        return b.arrearsPeriods - a.arrearsPeriods;
      }
      const noticeOrder =
        Number(
          b.estimatedNetAmount == null ||
            b.rows.some((row) => row.warnings.length > 0),
        ) -
        Number(
          a.estimatedNetAmount == null ||
            a.rows.some((row) => row.warnings.length > 0),
        );
      if (noticeOrder !== 0) return noticeOrder;
      const oldestOrder = a.oldestPeriodStart.localeCompare(
        b.oldestPeriodStart,
      );
      if (oldestOrder !== 0) return oldestOrder;
      return a.employeeFullName.localeCompare(b.employeeFullName, "es-MX");
    });
}

import type { SettlementBacklogRow } from "../../domain/entities";

export type BacklogRhythm = "weekly" | "biweekly" | "monthly";

export const BACKLOG_RHYTHMS: readonly BacklogRhythm[] = [
  "weekly",
  "biweekly",
  "monthly",
];

export interface SettlementBacklogOperatorGroup {
  readonly employeeId: string;
  readonly employeeFullName: string;
  /** Lo que paga el corte (y los pagos de solo reembolsos). */
  readonly rows: readonly SettlementBacklogRow[];
  /** Lo que el corte no toma: se paga con «Pago fuera de ciclo». */
  readonly outOfCycleRows: readonly SettlementBacklogRow[];
  readonly periodCount: number;
  readonly arrearsPeriods: number;
  readonly oldestPeriodStart: string;
  readonly latestPeriodEnd: string;
  /** Suma de lo calculado; `null` si falta el monto de algo que paga el corte. */
  readonly estimatedNetAmount: number | null;
}

function inclusiveDays(start: string, end: string): number {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 7;
  return Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
}

/** `salaryPeriod` manda; sin él, 7/8 días = semanal y periodos mayores = quincenal. */
export function inferBacklogRhythm(
  row: Pick<SettlementBacklogRow, "periodStart" | "periodEnd" | "salaryPeriod">,
): BacklogRhythm {
  if (row.salaryPeriod) return row.salaryPeriod;
  return inclusiveDays(row.periodStart, row.periodEnd) <= 8
    ? "weekly"
    : "biweekly";
}

export function isOpenPeriodRow(row: SettlementBacklogRow): boolean {
  return row.rowGroup === "open_period";
}

/** Los pagos de solo reembolsos no llevan motivo: se muestran como lo que se debe. */
function isOutOfCycleRow(row: SettlementBacklogRow): boolean {
  return row.rowGroup === "out_of_cycle" && row.outOfCycleReason != null;
}

export function countBacklogRhythms(
  rows: readonly SettlementBacklogRow[],
): Record<BacklogRhythm, number> {
  const employees = {
    weekly: new Set<string>(),
    biweekly: new Set<string>(),
    monthly: new Set<string>(),
  };
  for (const row of rows) {
    if (isOpenPeriodRow(row)) continue;
    employees[inferBacklogRhythm(row)].add(row.employeeId);
  }
  return {
    weekly: employees.weekly.size,
    biweekly: employees.biweekly.size,
    monthly: employees.monthly.size,
  };
}

/** Ritmo a mostrar: el elegido o, si no tiene operadores, el primero que sí. */
export function resolveBacklogRhythm(
  counts: Record<BacklogRhythm, number>,
  selected: BacklogRhythm = "weekly",
): BacklogRhythm {
  if (counts[selected] > 0) return selected;
  return BACKLOG_RHYTHMS.find((rhythm) => counts[rhythm] > 0) ?? selected;
}

function sumEstimates(
  rows: readonly SettlementBacklogRow[],
  outOfCycleRows: readonly SettlementBacklogRow[],
): number | null {
  if (rows.some((row) => row.estimatedNetAmount == null)) return null;
  const amounts = [...rows, ...outOfCycleRows]
    .map((row) => row.estimatedNetAmount)
    .filter((amount): amount is number => amount != null);
  if (amounts.length === 0) return null;
  return Math.round(amounts.reduce((sum, amount) => sum + amount, 0) * 100) / 100;
}

/**
 * TB2-P3-3: una fila por operador dentro del ritmo. Los operadores con deuda de
 * más de un periodo aparecen primero; entre ellos, la deuda más antigua primero.
 * El periodo en curso no entra: se muestra aparte.
 */
export function groupSettlementBacklog(
  rows: readonly SettlementBacklogRow[],
  rhythm: BacklogRhythm,
): SettlementBacklogOperatorGroup[] {
  const byEmployee = new Map<string, SettlementBacklogRow[]>();

  for (const row of rows) {
    if (isOpenPeriodRow(row) || inferBacklogRhythm(row) !== rhythm) continue;
    const current = byEmployee.get(row.employeeId) ?? [];
    current.push(row);
    byEmployee.set(row.employeeId, current);
  }

  return [...byEmployee.values()]
    .map((employeeRows) => {
      const all = [...employeeRows].sort((a, b) =>
        a.periodStart.localeCompare(b.periodStart),
      );
      const outOfCycleRows = all.filter(isOutOfCycleRow);
      const sorted = all.filter((row) => !isOutOfCycleRow(row));
      return {
        employeeId: all[0]!.employeeId,
        employeeFullName: all[0]!.employeeFullName,
        rows: sorted,
        outOfCycleRows,
        periodCount: sorted.length,
        // API anterior sin `isArrears`: todo menos el último periodo.
        arrearsPeriods: sorted.some((row) => row.isArrears !== undefined)
          ? sorted.filter((row) => row.isArrears).length
          : Math.max(0, sorted.length - 1),
        oldestPeriodStart: all[0]!.periodStart,
        latestPeriodEnd: all[all.length - 1]!.periodEnd,
        estimatedNetAmount: sumEstimates(sorted, outOfCycleRows),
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

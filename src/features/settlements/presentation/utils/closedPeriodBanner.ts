import type {
  SettlementBacklogRow,
  SettlementWorkbenchSummary,
} from "../../domain/entities";
import type { PayRunSummary } from "../../domain/payRun";
import type { ClosedPeriodBannerModel } from "../components/SettlementClosedPeriodBanner";

const MONTH_SHORT_ES = [
  "ENE",
  "FEB",
  "MAR",
  "ABR",
  "MAY",
  "JUN",
  "JUL",
  "AGO",
  "SEP",
  "OCT",
  "NOV",
  "DIC",
] as const;

/** Semana ISO (1–53) a partir de fecha calendario `YYYY-MM-DD`. */
export function isoWeekNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function dayOfMonth(isoDate: string): number {
  return Number(isoDate.slice(8, 10));
}

function monthLabel(isoDate: string): string {
  const month = Number(isoDate.slice(5, 7));
  return MONTH_SHORT_ES[month - 1] ?? "";
}

function periodKey(row: Pick<SettlementBacklogRow, "periodStart" | "periodEnd">): string {
  return `${row.periodStart}|${row.periodEnd}`;
}

/** Corrida cuyo `current_period` coincide con el periodo anunciado. */
export function findPayRunForPeriod(
  payRuns: readonly PayRunSummary[],
  periodStart: string,
  periodEnd: string,
): PayRunSummary | null {
  return (
    payRuns.find(
      (run) =>
        run.currentPeriod.periodStart === periodStart &&
        run.currentPeriod.periodEnd === periodEnd,
    ) ?? null
  );
}

/** TEC-B F2: `days_to_pay` de la corrida cuyo periodo actual coincide. */
export function resolvePayRunDaysToPay(
  payRuns: readonly PayRunSummary[],
  periodStart: string,
  periodEnd: string,
): number | null {
  return findPayRunForPeriod(payRuns, periodStart, periodEnd)?.daysToPay ?? null;
}

/**
 * Deriva el aviso de periodo cerrado desde backlog + summary KPIs.
 * El título solo cuenta operadores del periodo anunciado (D4 / C7).
 */
export function resolveClosedPeriodBanner(
  summary: SettlementWorkbenchSummary,
  backlog: readonly SettlementBacklogRow[],
  payRuns: readonly PayRunSummary[] = [],
): ClosedPeriodBannerModel | null {
  const kpiCount = summary.kpis?.toArm.count ?? summary.pending;
  if (kpiCount <= 0 || backlog.length === 0) return null;

  const first = backlog[0]!;
  const announcedStart = first.periodStart;
  const announcedEnd = first.periodEnd;
  const announcedKey = periodKey(first);
  const payRun = findPayRunForPeriod(payRuns, announcedStart, announcedEnd);
  const daysToPay = payRun?.daysToPay ?? null;
  const payDate = payRun?.payDate ?? null;

  const samePeriod = backlog.filter((row) => periodKey(row) === announcedKey);
  const otherPeriodCount = backlog.length - samePeriod.length;
  /** Operadores con filas de periodos anteriores en el mismo backlog (= atrasados en el corte). */
  const arrearsOperatorsCount = new Set(
    backlog
      .filter((row) => periodKey(row) !== announcedKey)
      .map((row) => row.employeeId),
  ).size;

  const homogeneous =
    samePeriod.length > 0 &&
    Boolean(announcedStart) &&
    Boolean(announcedEnd);

  const operatorCount = samePeriod.length;
  const periodEstimatedSum = samePeriod.reduce(
    (sum, row) => sum + (row.estimatedNetAmount ?? 0),
    0,
  );
  const warningsCount = samePeriod.filter((row) => row.warnings.length > 0)
    .length;

  /** PM-01 / D-PM-3: no publicar Estimado $0.00 con operadores pendientes. */
  const resolveEstimate = (
    raw: number,
    operators: number,
  ): number | null => (operators > 0 && raw <= 0 ? null : raw);

  if (!homogeneous) {
    const rawEstimate =
      summary.kpis?.toArm.amount ??
      backlog.reduce((sum, row) => sum + (row.estimatedNetAmount ?? 0), 0);
    return {
      monthLabel: monthLabel(announcedStart || announcedEnd),
      dayRange: announcedStart && announcedEnd
        ? `${dayOfMonth(announcedStart)}–${dayOfMonth(announcedEnd)}`
        : "—",
      weekLabel: "",
      operatorCount: backlog.length,
      estimatedAmount: resolveEstimate(rawEstimate, backlog.length),
      warningsCount: backlog.filter((row) => row.warnings.length > 0).length,
      otherPeriodsCount: 0,
      arrearsOperatorsCount: 0,
      periodStart: announcedStart,
      periodEnd: announcedEnd,
      namedWeek: false,
      daysToPay,
      payDate,
    };
  }

  const week = isoWeekNumber(announcedEnd || announcedStart);
  const rawEstimate =
    otherPeriodCount === 0 && summary.kpis?.toArm.amount != null
      ? summary.kpis.toArm.amount
      : periodEstimatedSum;

  return {
    monthLabel: monthLabel(announcedStart),
    dayRange: `${dayOfMonth(announcedStart)}–${dayOfMonth(announcedEnd)}`,
    weekLabel: String(week),
    operatorCount,
    estimatedAmount: resolveEstimate(rawEstimate, operatorCount),
    warningsCount,
    otherPeriodsCount: otherPeriodCount,
    arrearsOperatorsCount,
    periodStart: announcedStart,
    periodEnd: announcedEnd,
    namedWeek: true,
    daysToPay,
    payDate,
  };
}

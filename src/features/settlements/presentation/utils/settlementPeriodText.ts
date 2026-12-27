import type { DriverSettlement } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatPeriodShort } from "./payRunFormat";

const copy = settlementsCopy.workbench.batchRegister;

type PeriodSource = Pick<DriverSettlement, "settlementKind" | "periodStart" | "periodEnd">;

/** Días calendario entre dos YYYY-MM-DD (b − a). */
export function daysBetweenYmd(a: string, b: string): number {
  const ms =
    Date.parse(`${b.slice(0, 10)}T00:00:00Z`) -
    Date.parse(`${a.slice(0, 10)}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** El pago no trae su ritmo: se deduce de los días que cubre, contando ambos extremos. */
function rhythmOf(start: string, end: string): "week" | "fortnight" | "other" {
  const days = daysBetweenYmd(start, end) + 1;
  if (days === 7) return "week";
  if (days >= 13 && days <= 16) return "fortnight";
  return "other";
}

/** Periodos distintos y su ritmo común; `null` si a algún pago le falta una fecha. */
function summarizePeriods(rows: readonly PeriodSource[]) {
  if (rows.length === 0 || rows.some((row) => !row.periodStart || !row.periodEnd)) return null;
  const pairs = new Map<string, { start: string; end: string }>();
  for (const row of rows) {
    const start = row.periodStart.slice(0, 10);
    const end = row.periodEnd.slice(0, 10);
    pairs.set(`${start}|${end}`, { start, end });
  }
  const periods = [...pairs.values()];
  const rhythms = new Set(periods.map(({ start, end }) => rhythmOf(start, end)));
  return {
    count: periods.length,
    rhythm: rhythms.size === 1 ? [...rhythms][0]! : ("other" as const),
    start: periods.map(({ start }) => start).sort()[0]!,
    end: periods.map(({ end }) => end).sort().at(-1)!,
  };
}

const kindOf = (row: PeriodSource) => row.settlementKind ?? "regular";

/** De qué periodo es la selección; solo el pago normal cubre uno. */
export function describeSelectionPeriod(settlements: readonly PeriodSource[]): string | null {
  const regular = settlements.filter((s) => kindOf(s) === "regular");
  const others = settlements.filter((s) => kindOf(s) !== "regular");
  const onlyReimbursements = others.every((s) => kindOf(s) === "reimbursement_only");
  if (others.length > 0 && regular.length === 0) {
    return onlyReimbursements ? copy.reimbursementsOnly : copy.outOfCycleOnly;
  }

  const summary = summarizePeriods(regular);
  if (!summary) return null;
  const range = formatPeriodShort(summary.start, summary.end);
  const text =
    summary.count === 1
      ? copy.onePeriod[summary.rhythm](range)
      : copy.manyPeriods[summary.rhythm](summary.count, range);
  if (others.length === 0) return text;
  return onlyReimbursements ? copy.withReimbursements(text) : copy.withOutOfCycle(text);
}

/** «2 semanas» solo si cada pago es de una semana distinta; si no, «2 pagos». */
export function describeOperatorPayments(settlements: readonly PeriodSource[]): string {
  const summary = settlements.some((s) => kindOf(s) !== "regular")
    ? null
    : summarizePeriods(settlements);
  const rhythm = summary?.count === settlements.length ? summary.rhythm : "other";
  return copy.operatorPayments[rhythm](settlements.length);
}

/** El pago cubre siete días: solo entonces se le puede llamar «la semana». */
export function isWeekPayment(start: string, end: string): boolean {
  return rhythmOf(start, end) === "week";
}

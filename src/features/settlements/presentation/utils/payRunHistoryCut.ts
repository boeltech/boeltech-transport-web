import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";
import { formatPeriodShort } from "./payRunFormat";

const copy = payRunCopy.history;

/**
 * Etiqueta «Corte» de Operate-Pag-Pagados (TB4-P3-2).
 * Periodo ancla del corte → `ritmo · formatPeriodShort`.
 */
export function formatPayRunHistoryCut(row: PayRunHistoryRow): string {
  const rhythm = copy.rhythms[row.salaryPeriod];
  if (row.periodStart && row.periodEnd) {
    return `${rhythm} · ${formatPeriodShort(row.periodStart, row.periodEnd)}`;
  }
  return rhythm;
}

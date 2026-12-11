import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";
import { formatPeriodShort } from "./payRunFormat";

const copy = payRunCopy.history;

/**
 * Etiqueta «Corte» de Operate-Pag-Pagados.
 * Si el API añade `period_start` / `period_end` al historial, se muestran con
 * `formatPeriodShort`; hoy solo viene el ritmo.
 */
export function formatPayRunHistoryCut(
  row: PayRunHistoryRow & {
    readonly periodStart?: string | null;
    readonly periodEnd?: string | null;
  },
): string {
  const rhythm = copy.rhythms[row.salaryPeriod];
  if (row.periodStart && row.periodEnd) {
    return `${rhythm} · ${formatPeriodShort(row.periodStart, row.periodEnd)}`;
  }
  return rhythm;
}

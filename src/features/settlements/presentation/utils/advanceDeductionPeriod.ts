/**
 * Periodo de «Se descuenta en» / aviso supera pago (TEC-B F7 · Ant-Abiertos).
 * Preferir periodo del backlog del operador; si no hay, semana sugerida CDMX.
 *
 * Gap API: sin `next_deduction_period` en GET advances, el corte por operador
 * puede no coincidir 1:1 con el ritmo real si no está en el backlog.
 */

import { buildSuggestedSettlementPeriod } from "./buildSuggestedSettlementPeriod";
import { formatPeriodShort } from "./payRunFormat";

export interface AdvanceDeductionPeriod {
  readonly periodStart: string;
  readonly periodEnd: string;
}

export interface BacklogPeriodRow {
  readonly employeeId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
}

export function fallbackAdvanceDeductionPeriod(
  asOfDate?: string,
): AdvanceDeductionPeriod {
  return buildSuggestedSettlementPeriod({
    salaryPeriod: "weekly",
    asOfDate,
  });
}

export function resolveAdvanceDeductionPeriod(
  employeeId: string,
  backlog: readonly BacklogPeriodRow[] | undefined,
  fallback: AdvanceDeductionPeriod = fallbackAdvanceDeductionPeriod(),
): AdvanceDeductionPeriod {
  const row = backlog?.find((entry) => entry.employeeId === employeeId);
  if (row?.periodStart && row?.periodEnd) {
    return { periodStart: row.periodStart, periodEnd: row.periodEnd };
  }
  return fallback;
}

/** `Corte 30 nov – 6 dic` */
export function formatAdvanceDeductionCutLabel(
  periodStart: string,
  periodEnd: string,
): string {
  return `Corte ${formatPeriodShort(periodStart, periodEnd)}`;
}

/** `30 nov – 6 dic` (para «semana …» del alert). */
export function formatAdvancePeriodSpan(
  periodStart: string,
  periodEnd: string,
): string {
  return formatPeriodShort(periodStart, periodEnd);
}

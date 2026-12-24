/**
 * Periodo de «Se descuenta en» / aviso supera pago (TEC-B F7 · Ant-Abiertos).
 * SoT: `DriverAdvance.nextDeductionPeriod` (GET advances). `null` → sin fecha.
 */

import { formatPeriodShort } from "./payRunFormat";
import type { AdvanceNextDeductionPeriod } from "../../domain/entities";

export interface AdvanceDeductionPeriod {
  readonly periodStart: string;
  readonly periodEnd: string;
}

/** Convierte el shape API (`start`/`end`) a periodo de UI. `null` si no hay corte. */
export function periodFromNextDeduction(
  next: AdvanceNextDeductionPeriod | null | undefined,
): AdvanceDeductionPeriod | null {
  const start = next?.start?.trim() ?? "";
  const end = next?.end?.trim() ?? "";
  if (!start || !end) return null;
  return { periodStart: start, periodEnd: end };
}

/** `Corte 30 nov – 6 dic` */
export function formatAdvanceDeductionCutLabel(
  periodStart: string,
  periodEnd: string,
): string {
  return `Corte ${formatPeriodShort(periodStart, periodEnd)}`;
}

/** `30 nov – 6 dic` (para «del corte …» del aviso). */
export function formatAdvancePeriodSpan(
  periodStart: string,
  periodEnd: string,
): string {
  return formatPeriodShort(periodStart, periodEnd);
}

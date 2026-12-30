import type { SettlementPreview } from "@features/settlements";
import { hirePeriodCopy } from "@features/settlements/presentation/copy/hirePeriodCopy";
import {
  isBeforeHire,
  proratedNotice,
} from "@features/settlements/presentation/utils/hirePeriod";
import {
  formatDayWithYear,
  formatPeriodShort,
} from "@features/settlements/presentation/utils/payRunFormat";
import type { TemplateVersionPreview } from "../../domain/entities";
import { compensationCopy } from "../copy/compensationCopy";

const copy = compensationCopy.builder.tryOperatorSheet;

function isAllZero({ summary }: SettlementPreview): boolean {
  return [
    summary.totalCommissions,
    summary.totalBaseSalary,
    summary.totalFixedAllowances ?? 0,
    summary.totalReimbursements,
    summary.totalDeductions ?? 0,
    summary.suggestedAdvanceDeduction,
    summary.netAmount,
  ].every((amount) => amount === 0);
}

function hasTripsOrExpenses(preview: SettlementPreview | null): boolean {
  return (
    preview != null &&
    (preview.summary.totalCommissions !== 0 || preview.summary.totalReimbursements !== 0)
  );
}

/**
 * ST-11 · Un solo aviso, por orden: ya pagado, creado sin registrar, ingreso. Los de «ceros»
 * solo salen si toda la tabla está en cero. ST-1: con viajes o gastos en un periodo anterior al
 * ingreso, se explica por qué el sueldo sale en cero.
 */
export function getTryOperatorNotice({
  current,
  candidate,
  periodPayment,
}: TemplateVersionPreview): string | null {
  const block = candidate.periodicBlock;
  if (!isAllZero(candidate) || (current && !isAllZero(current))) {
    if (!isBeforeHire(block)) return proratedNotice(block);
    return block?.hireDate && (hasTripsOrExpenses(candidate) || hasTripsOrExpenses(current))
      ? hirePeriodCopy.onlyTrips(formatDayWithYear(block.hireDate))
      : null;
  }

  const period = formatPeriodShort(candidate.periodStart, candidate.periodEnd);
  if (periodPayment?.status === "disbursed" || block?.status === "excluded_external") {
    return copy.zeroPaid(period);
  }
  if (periodPayment) return copy.zeroUnregistered(period);
  return isBeforeHire(block) && block?.hireDate
    ? copy.zeroBeforeHire(formatDayWithYear(block.hireDate), period)
    : null;
}

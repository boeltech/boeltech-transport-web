import type { SettlementPreview } from "@features/settlements";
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

/**
 * ST-11 · Un solo aviso, por orden: ya pagado, creado sin registrar, ingreso. Los de «ceros»
 * solo salen si toda la tabla está en cero.
 */
export function getTryOperatorNotice({
  current,
  candidate,
  periodPayment,
}: TemplateVersionPreview): string | null {
  const block = candidate.periodicBlock;
  if (!isAllZero(candidate) || (current && !isAllZero(current))) return proratedNotice(block);

  const period = formatPeriodShort(candidate.periodStart, candidate.periodEnd);
  if (periodPayment?.status === "disbursed" || block?.status === "excluded_external") {
    return copy.zeroPaid(period);
  }
  if (periodPayment) return copy.zeroUnregistered(period);
  return isBeforeHire(block) && block?.hireDate
    ? copy.zeroBeforeHire(formatDayWithYear(block.hireDate), period)
    : null;
}

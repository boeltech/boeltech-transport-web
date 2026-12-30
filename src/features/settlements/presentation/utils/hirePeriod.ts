import type { PeriodicBlockPreview, SettlementPreview } from "../../domain/entities";
import type { PayRunLine, PayRunWarningCode } from "../../domain/payRun";
import { hirePeriodCopy } from "../copy/hirePeriodCopy";
import { formatDayWithYear } from "./payRunFormat";

const HIRE_CODES: ReadonlySet<PayRunWarningCode> = new Set<PayRunWarningCode>([
  "period_before_hire",
  "period_prorated_hire",
]);

export function isHireWarning(code: PayRunWarningCode): boolean {
  return HIRE_CODES.has(code);
}

/** Lo que dice el corte sobre el ingreso en ese periodo, tal como llega del API. */
export function hireMessages(line: Pick<PayRunLine, "warnings">): string[] {
  return line.warnings.filter(({ code }) => isHireWarning(code)).map(({ message }) => message);
}

export function isBeforeHire(block: PeriodicBlockPreview | undefined): boolean {
  return block?.notOwedReason === "before_hire";
}

/** Se pagan solo algunos días y hay algo del periodo en este pago; `null` si va completo. */
export function proratedNotice(block: PeriodicBlockPreview | undefined): string | null {
  if (!block?.hireDate || !block.proration) return null;
  if (!block.concepts?.some((row) => row.included && row.amount !== 0)) return null;
  const { workedDays, divisorDays } = block.proration;
  return hirePeriodCopy.prorated(formatDayWithYear(block.hireDate), workedDays, divisorDays);
}

/** El mismo aviso del corte para una vista previa, que solo trae los datos. */
export function previewHireNotice(preview: SettlementPreview | undefined): string | null {
  const block = preview?.periodicBlock;
  if (!preview || !block?.hireDate) return null;
  if (!isBeforeHire(block)) return proratedNotice(block);
  const hasPay =
    preview.eligibleTrips.length > 0 ||
    preview.summary.totalReimbursements > 0 ||
    (preview.reimbursementsRequiringPayee?.length ?? 0) > 0;
  const date = formatDayWithYear(block.hireDate);
  return hasPay ? hirePeriodCopy.onlyTrips(date) : hirePeriodCopy.nothingOwed(date);
}

/** Agrega ` · 8 de 15 días` al concepto si el periodo se paga por días. */
export function withPaidDays(label: string, block: PeriodicBlockPreview | undefined): string {
  return block?.proration
    ? hirePeriodCopy.withDays(label, block.proration.workedDays, block.proration.divisorDays)
    : label;
}

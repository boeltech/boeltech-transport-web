import type { DriverAdvance, DriverSettlement } from "../../domain/entities";
import { ADVANCE_CATEGORY_LABELS } from "../../domain/enums";
import {
  ADJUSTMENT_ERROR,
  adjustmentMovesMoney,
  type AdjustmentCredit,
  type SettlementAdjustmentRow,
  type SettlementAdjustmentInfo,
} from "../../domain/settlementAdjustments";
import { adjustmentCopy } from "../copy/adjustmentCopy";

export function payRunCreditLabel(credit: AdjustmentCredit): string {
  return credit.adjusts
    ? adjustmentCopy.adjustmentOf(credit.adjusts.settlementNumber)
    : adjustmentCopy.payRunCreditGeneric;
}

/** Saldo que nació de un ajuste: no se entregó dinero. */
export function isOverpaymentBalance(advance: Pick<DriverAdvance, "category">): boolean {
  return advance.category === "overpayment";
}

export function advanceCategoryLabel(advance: Pick<DriverAdvance, "category" | "folio">): string {
  if (isOverpaymentBalance(advance)) return adjustmentCopy.advance.label(advance.folio);
  return ADVANCE_CATEGORY_LABELS[advance.category] ?? advance.category;
}

/**
 * Un ajuste autorizado que no entrega dinero no está «Autorizado, por pagar»: espera un corte.
 * `null` = el estado normal del pago.
 */
export function adjustmentStatusLabel(settlement: {
  readonly status: string;
  readonly settlementKind?: string | null;
  readonly adjustment?: SettlementAdjustmentInfo | null;
}): string | null {
  const resolution = settlement.adjustment?.resolution;
  if (settlement.status !== "approved" || adjustmentMovesMoney(settlement)) return null;
  return resolution && resolution !== "separate_payment"
    ? adjustmentCopy.detail.status[resolution]
    : null;
}

/** Igual, en la lista de ajustes del pago original: ahí sí se sabe si ya se tomó. */
export function adjustmentRowStatusLabel(row: SettlementAdjustmentRow): string | null {
  if (row.status !== "approved" || !row.resolution || row.resolution === "separate_payment") {
    return null;
  }
  if (row.takenBy) return adjustmentCopy.detail.status.taken;
  if (row.balanceRemaining === 0) return adjustmentCopy.detail.status.done;
  return adjustmentCopy.detail.status[row.resolution];
}

/** El API pide el aviso vigente: no se mandó o cambió de versión. */
export function isDeductionNoticeError(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === ADJUSTMENT_ERROR.noticeRequired;
}

/** Qué pasa al cancelar un ajuste autorizado que no entrega dinero; `null` en los demás pagos. */
export function adjustmentCancelEffect(settlement: Pick<DriverSettlement, "status"> & {
  readonly settlementKind?: string | null;
  readonly adjustment?: SettlementAdjustmentInfo | null;
}): string | null {
  const resolution = settlement.adjustment?.resolution;
  if (settlement.status !== "approved" || adjustmentMovesMoney(settlement)) return null;
  if (!resolution || resolution === "separate_payment") return null;
  const { cancel } = adjustmentCopy.detail;
  return `${cancel[resolution]} ${cancel.warning}`;
}

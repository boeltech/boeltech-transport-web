/**
 * Ajustar un pago ya hecho: el original no cambia; cada corrección es otro folio ligado.
 * La diferencia y el plan de descuento los calcula siempre el API.
 */

import type { SettlementItemType, SettlementStatus } from "./enums";
import { roundCents } from "./settlementTotals";

/** Lo que se elige al capturar. */
export type AdjustmentChoice = "separate_payment" | "next_cut" | "deduct";
/** `offset`: el API lo decide cuando lo que faltó solo baja un pago de más pendiente. */
export type AdjustmentResolution = AdjustmentChoice | "offset";

export const ADJUSTMENT_RESOLUTIONS: readonly AdjustmentResolution[] = [
  "separate_payment",
  "next_cut",
  "deduct",
  "offset",
];

export const ADJUSTMENT_REASON_MIN = 5;
export const ADJUSTMENT_REASON_MAX = 500;

export interface SettlementRef {
  readonly id: string;
  readonly settlementNumber: string;
}

export interface SettlementAdjustmentRow extends SettlementRef {
  readonly status: SettlementStatus;
  /** Con signo: a favor del operador, positivo. */
  readonly delta: number;
  readonly resolution: AdjustmentResolution | null;
  /** `null` si el API no lo manda en la lista. */
  readonly reason: string | null;
  /** Solo `next_cut`: el pago que ya lo sumó; `null` = por sumar. */
  readonly takenBy: SettlementRef | null;
  /** Solo `deduct` autorizado: lo que falta descontar. */
  readonly balanceRemaining: number | null;
}

/** Datos propios de un pago de tipo `adjustment`. */
export interface SettlementAdjustmentInfo {
  readonly delta: number;
  readonly resolution: AdjustmentResolution | null;
  readonly reason: string | null;
  /** Importe por pago; `null` = completo. */
  readonly periodCap: number | null;
  readonly agreedOn: string | null;
}

export interface AdjustmentLine {
  readonly itemId: string;
  readonly itemType: SettlementItemType;
  readonly concept: string;
  readonly tripId: string | null;
  readonly tripCode: string | null;
  readonly isDeduction: boolean;
  readonly originalAmount: number;
  readonly currentAmount: number;
  readonly editable: boolean;
  readonly lockedReason: "advance" | "reimbursement" | "credit" | null;
}

export interface DeductionNoticeRef {
  /** `contractor` = prestador de servicios; cualquier otro código usa el texto de empleado. */
  readonly code: string;
  readonly version: string;
}

/** Por qué ningún corte le paga; un motivo que esta versión no conoce llega como `null`. */
export type NextCutReason = "contractor" | "no_pay_period" | "inactive";

export interface AdjustmentNextCut {
  readonly available: boolean;
  readonly reason: NextCutReason | null;
}

export interface AdjustmentContext {
  readonly settlement: SettlementRef & {
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly netAmount: number;
  };
  /** Huella del total vigente: si cambió, el API responde 409. */
  readonly baselineRevision: string;
  readonly currentNet: number;
  readonly lines: readonly AdjustmentLine[];
  readonly adjustments: readonly SettlementAdjustmentRow[];
  readonly inProcess: (SettlementRef & { readonly status: SettlementStatus }) | null;
  readonly overpayBalance: number;
  readonly deductionNotice: DeductionNoticeRef;
  readonly nextCut: AdjustmentNextCut;
}

export interface AdjustmentNewItem {
  readonly description: string;
  readonly amount: number;
  readonly isDeduction?: boolean;
  readonly tripId?: string;
}

/** Lo que decide los importes: lo comparten la vista previa y el alta. */
export interface AdjustmentAmounts {
  readonly baselineRevision: string;
  readonly lines: ReadonlyArray<{ readonly itemId: string; readonly correctedAmount: number }>;
  readonly newItems: readonly AdjustmentNewItem[];
  readonly resolution: AdjustmentChoice;
  /** Solo `deduct`: ahí siempre viaja; `null` = completo. */
  readonly periodDeductionCap?: number | null;
}

export interface AdjustmentWritePayload extends AdjustmentAmounts {
  readonly reason: string;
  readonly agreedOn?: string | null;
  readonly deductionNoticeSeen?: DeductionNoticeRef;
  readonly submitForApproval: boolean;
}

export interface AdjustmentPlanStep {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly amount: number;
  readonly estimatedNetBefore: number | null;
  readonly estimatedNetAfter: number | null;
}

export interface AdjustmentPreview {
  readonly delta: number;
  readonly correctedNet: number;
  /** Parte de lo que faltó que baja un pago de más pendiente. */
  readonly offsetAmount: number;
  readonly resolution: AdjustmentResolution | null;
  /** Solo los cortes en que toca este ajuste: pueden no ser seguidos, o no haber ninguno. */
  readonly deductionPlan: readonly AdjustmentPlanStep[];
  /** Otros saldos abiertos: cada corte descuenta uno solo, el mayor. */
  readonly otherOpenBalances: { readonly count: number; readonly total: number };
  /** El primer descuento no es el del siguiente corte. */
  readonly startsInLaterCut: boolean;
}

/** Ajuste autorizado que un corte suma: a qué pago corrige y por cuánto. */
export interface AdjustmentCredit extends SettlementRef {
  readonly adjusts: SettlementRef | null;
  readonly amount: number;
}

export const ADJUSTMENT_ERROR = {
  notAdjustable: "SETTLEMENT_NOT_ADJUSTABLE",
  inProcess: "ADJUSTMENT_IN_PROCESS",
  baselineChanged: "ADJUSTMENT_BASELINE_CHANGED",
  noDifference: "ADJUSTMENT_NO_DIFFERENCE",
  resolutionMismatch: "ADJUSTMENT_RESOLUTION_MISMATCH",
  lineLocked: "ADJUSTMENT_LINE_LOCKED",
  noticeRequired: "DEDUCTION_NOTICE_REQUIRED",
  nextCutUnavailable: "ADJUSTMENT_NEXT_CUT_UNAVAILABLE",
} as const;

/** Un ajuste sin entrega de dinero nunca queda «Por pagar». */
export function adjustmentMovesMoney(settlement: {
  readonly settlementKind?: string | null;
  readonly adjustment?: SettlementAdjustmentInfo | null;
}): boolean {
  if (settlement.settlementKind !== "adjustment") return true;
  return settlement.adjustment?.resolution === "separate_payment";
}

/** Un descuento por pago de más exige ver el aviso legal al autorizar. */
export function needsDeductionNotice(settlement: {
  readonly settlementKind?: string | null;
  readonly adjustment?: SettlementAdjustmentInfo | null;
}): boolean {
  return (
    settlement.settlementKind === "adjustment" && settlement.adjustment?.resolution === "deduct"
  );
}

/** Importe que se muestra: en un ajuste es la diferencia con signo, no el neto (que va en cero). */
export function settlementDisplayAmount(settlement: {
  readonly netAmount: number;
  readonly settlementKind?: string | null;
  readonly adjustment?: SettlementAdjustmentInfo | null;
}): number {
  return settlement.settlementKind === "adjustment" && settlement.adjustment
    ? settlement.adjustment.delta
    : settlement.netAmount;
}

/** Solo los autorizados o pagados cambian el total de la semana. */
export function adjustmentCounts(row: Pick<SettlementAdjustmentRow, "status">): boolean {
  return row.status === "approved" || row.status === "disbursed";
}

/** El API ya dijo en qué pago se sumó o cuánto falta descontar. */
export function hasAdjustmentProgress(row: SettlementAdjustmentRow): boolean {
  return row.takenBy !== null || (row.balanceRemaining !== null && adjustmentCounts(row));
}

export function isAdjustableSettlement(settlement: {
  readonly status: SettlementStatus;
  readonly settlementKind: string;
}): boolean {
  return (
    settlement.status === "disbursed" &&
    (settlement.settlementKind === "regular" || settlement.settlementKind === "complement")
  );
}

/**
 * Hacia dónde va la corrección, solo para saber qué pregunta y qué resolución pedir. El importe
 * que se muestra es siempre el de la vista previa.
 */
export function adjustmentDirection(
  lines: ReadonlyArray<{ readonly isDeduction: boolean; readonly from: number; readonly to: number }>,
  newItems: readonly AdjustmentNewItem[],
): "owed" | "overpaid" | "same" {
  const total = roundCents(
    lines.reduce((sum, line) => sum + (line.isDeduction ? line.from - line.to : line.to - line.from), 0) +
      newItems.reduce((sum, item) => sum + (item.isDeduction ? -item.amount : item.amount), 0),
  );
  return total > 0 ? "owed" : total < 0 ? "overpaid" : "same";
}

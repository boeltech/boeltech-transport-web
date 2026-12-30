import {
  ADJUSTMENT_RESOLUTIONS,
  type AdjustmentAmounts,
  type AdjustmentContext,
  type AdjustmentCredit,
  type AdjustmentPreview,
  type AdjustmentResolution,
  type AdjustmentWritePayload,
  type DeductionNoticeRef,
  type NextCutReason,
  type SettlementAdjustmentInfo,
  type SettlementAdjustmentRow,
  type SettlementRef,
} from "../domain/settlementAdjustments";
import type { SettlementItemType, SettlementStatus } from "../domain/enums";

type ApiMoney = number | string;

export interface ApiSettlementRefRaw {
  id: string;
  settlement_number: string;
}

export interface ApiAdjustmentRowRaw extends ApiSettlementRefRaw {
  status: string;
  delta: ApiMoney;
  resolution: string | null;
  reason?: string | null;
  taken_by?: ApiSettlementRefRaw | null;
  balance_remaining?: ApiMoney | null;
}

export interface ApiAdjustmentCreditRaw {
  adjustment_id: string;
  settlement_number: string;
  adjusts?: ApiSettlementRefRaw | null;
  amount: ApiMoney;
}

export interface ApiAdjustmentInfoRaw {
  adjustment_delta?: ApiMoney | null;
  adjustment_resolution?: string | null;
  adjustment_reason?: string | null;
  adjustment_period_cap?: ApiMoney | null;
  adjustment_agreed_on?: string | null;
}

export interface ApiAdjustmentContextRaw {
  settlement: ApiSettlementRefRaw & {
    period_start: string;
    period_end: string;
    net_amount: ApiMoney;
  };
  baseline_revision: string;
  current_net: ApiMoney;
  lines: Array<{
    item_id: string;
    item_type: string;
    concept: string;
    trip_id: string | null;
    trip_code: string | null;
    is_deduction: boolean;
    original_amount: ApiMoney;
    current_amount: ApiMoney;
    editable: boolean;
    locked_reason: "advance" | "reimbursement" | "credit" | null;
  }>;
  adjustments: ApiAdjustmentRowRaw[];
  in_process: (ApiSettlementRefRaw & { status: string }) | null;
  overpay_balance: ApiMoney;
  deduction_notice: DeductionNoticeRef;
  /** El API anterior no lo manda. */
  next_cut?: { available: boolean; reason: string | null };
}

export interface ApiAdjustmentPreviewRaw {
  delta: ApiMoney;
  corrected_net: ApiMoney;
  offset_amount?: ApiMoney | null;
  resolution?: string | null;
  deduction_plan?: Array<{
    period_start: string;
    period_end: string;
    amount: ApiMoney;
    estimated_net_before: ApiMoney | null;
    estimated_net_after: ApiMoney | null;
  }> | null;
  /** Aditivos ST-8. */
  other_open_balances?: { count: number; total: ApiMoney };
  starts_in_later_cut?: boolean;
}

const NEXT_CUT_REASONS: readonly NextCutReason[] = ["contractor", "no_pay_period", "inactive"];

const nullable = (value: ApiMoney | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

export function mapAdjustmentResolution(raw: unknown): AdjustmentResolution | null {
  return ADJUSTMENT_RESOLUTIONS.find((known) => known === raw) ?? null;
}

export function mapSettlementRef(raw: ApiSettlementRefRaw | null | undefined): SettlementRef | null {
  return raw?.id ? { id: raw.id, settlementNumber: raw.settlement_number } : null;
}

export function mapAdjustmentRow(raw: ApiAdjustmentRowRaw): SettlementAdjustmentRow {
  return {
    id: raw.id,
    settlementNumber: raw.settlement_number,
    status: raw.status as SettlementStatus,
    delta: Number(raw.delta),
    resolution: mapAdjustmentResolution(raw.resolution),
    reason: raw.reason ?? null,
    takenBy: mapSettlementRef(raw.taken_by),
    balanceRemaining: nullable(raw.balance_remaining),
  };
}

export function mapAdjustmentCredit(raw: ApiAdjustmentCreditRaw): AdjustmentCredit {
  return {
    id: raw.adjustment_id,
    settlementNumber: raw.settlement_number,
    adjusts: mapSettlementRef(raw.adjusts),
    amount: Number(raw.amount),
  };
}

/** `null` si el API no mandó la diferencia: sin ella no hay importe que mostrar. */
export function mapAdjustmentInfo(raw: ApiAdjustmentInfoRaw): SettlementAdjustmentInfo | null {
  const delta = nullable(raw.adjustment_delta);
  if (delta === null) return null;
  return {
    delta,
    resolution: mapAdjustmentResolution(raw.adjustment_resolution),
    reason: raw.adjustment_reason ?? null,
    periodCap: nullable(raw.adjustment_period_cap),
    agreedOn: raw.adjustment_agreed_on?.slice(0, 10) ?? null,
  };
}

export function mapAdjustmentContext(raw: ApiAdjustmentContextRaw): AdjustmentContext {
  return {
    settlement: {
      id: raw.settlement.id,
      settlementNumber: raw.settlement.settlement_number,
      periodStart: raw.settlement.period_start,
      periodEnd: raw.settlement.period_end,
      netAmount: Number(raw.settlement.net_amount),
    },
    baselineRevision: raw.baseline_revision,
    currentNet: Number(raw.current_net),
    lines: raw.lines.map((line) => ({
      itemId: line.item_id,
      itemType: line.item_type as SettlementItemType,
      concept: line.concept,
      tripId: line.trip_id ?? null,
      tripCode: line.trip_code ?? null,
      isDeduction: line.is_deduction === true,
      originalAmount: Number(line.original_amount),
      currentAmount: Number(line.current_amount),
      editable: line.editable === true,
      lockedReason: line.locked_reason ?? null,
    })),
    adjustments: (raw.adjustments ?? []).map(mapAdjustmentRow),
    inProcess: raw.in_process
      ? {
          id: raw.in_process.id,
          settlementNumber: raw.in_process.settlement_number,
          status: raw.in_process.status as SettlementStatus,
        }
      : null,
    overpayBalance: Number(raw.overpay_balance) || 0,
    deductionNotice: raw.deduction_notice,
    nextCut: {
      available: raw.next_cut?.available ?? true,
      reason: NEXT_CUT_REASONS.find((known) => known === raw.next_cut?.reason) ?? null,
    },
  };
}

export function mapAdjustmentPreview(raw: ApiAdjustmentPreviewRaw): AdjustmentPreview {
  return {
    delta: Number(raw.delta),
    correctedNet: Number(raw.corrected_net),
    offsetAmount: Number(raw.offset_amount ?? 0),
    resolution: mapAdjustmentResolution(raw.resolution),
    deductionPlan: (raw.deduction_plan ?? []).map((step) => ({
      periodStart: step.period_start,
      periodEnd: step.period_end,
      amount: Number(step.amount),
      estimatedNetBefore: nullable(step.estimated_net_before),
      estimatedNetAfter: nullable(step.estimated_net_after),
    })),
    otherOpenBalances: {
      count: raw.other_open_balances?.count ?? 0,
      total: Number(raw.other_open_balances?.total ?? 0),
    },
    startsInLaterCut: raw.starts_in_later_cut ?? false,
  };
}

export function toAdjustmentAmountsBody(amounts: AdjustmentAmounts) {
  return {
    baseline_revision: amounts.baselineRevision,
    lines: amounts.lines.map((line) => ({
      item_id: line.itemId,
      corrected_amount: line.correctedAmount,
    })),
    new_items: amounts.newItems.map((item) => ({
      description: item.description,
      amount: item.amount,
      ...(item.isDeduction ? { is_deduction: true } : {}),
      ...(item.tripId ? { trip_id: item.tripId } : {}),
    })),
    resolution: amounts.resolution,
    ...(amounts.resolution === "deduct"
      ? { period_deduction_cap: amounts.periodDeductionCap ?? null }
      : {}),
  };
}

export function toAdjustmentWriteBody(payload: AdjustmentWritePayload) {
  return {
    ...toAdjustmentAmountsBody(payload),
    reason: payload.reason,
    ...(payload.resolution === "deduct"
      ? {
          agreed_on: payload.agreedOn ?? null,
          deduction_notice_seen: payload.deductionNoticeSeen,
        }
      : {}),
    submit_for_approval: payload.submitForApproval,
  };
}

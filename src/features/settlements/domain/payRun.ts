/**
 * Corrida del día de pago (addendum ADR-0085 P1/P2/P4 · pedido pagar-a-tiempo F6).
 * Contrato: `GET /settlements/pay-runs`, `GET /settlements/pay-runs/:salary_period`,
 * `POST …/create` y `POST …/review-and-pay` (API F2/F3).
 */

import type { AdjustmentCredit } from "./settlementAdjustments";
import type { SettlementStatus } from "./enums";
import type { PayRunLineAdjustment } from "./payRunAdjustments";
import type {
  SettlementCutEffect,
  SettlementCutSalaryPeriod,
  SettlementCutWarning,
  SettlementCutWarningCode,
} from "./settlementCut";

export type PayRunPeriod = SettlementCutSalaryPeriod;

export type PayRunExportFormat = "pdf" | "xlsx";

export type PayRunGroup = "attention" | "ready" | "excluded";

export type PayRunPaymentMethod = "bank_transfer" | "cash";

export type PayRunState = "empty" | "to_review" | "in_approval" | "to_register" | "paid";

export type PayRunWarningCode =
  | SettlementCutWarningCode
  | "too_many_pending_periods"
  /** El periodo del corte terminó antes de «Pagos en el sistema desde» (QA-37). */
  | "before_start_date";

/** 422 de `create` y `review-and-pay`: hay atrasos y falta la fecha (QA-37). */
export const PAY_RUNS_START_DATE_REQUIRED_CODE = "PAY_RUNS_START_DATE_REQUIRED";

/** 409 de `create` y `review-and-pay`: se crearía un pago que no se revisó (QA-41). */
export const PAY_RUN_CHANGED_CODE = "PAY_RUN_CHANGED";

/** 422 de `create`, `review-and-pay` y la vista previa: la semana ajustada ya tiene folio. */
export const PAY_RUN_LINE_ALREADY_CREATED_CODE = "PAY_RUN_LINE_ALREADY_CREATED";

export interface PayRunWarning {
  readonly code: PayRunWarningCode;
  readonly message: string;
}

/** Snapshot de tarifa en uso / transición (TB3R2-P3-5 · aditivo API). */
export interface PayRunTemplateSnapshot {
  readonly templateName: string | null;
  readonly templateVersion: number | null;
  readonly previousTemplateName: string | null;
  readonly previousTemplateVersion: number | null;
}

export const EMPTY_PAY_RUN_TEMPLATE: PayRunTemplateSnapshot = {
  templateName: null,
  templateVersion: null,
  previousTemplateName: null,
  previousTemplateVersion: null,
};

/** Una línea = un periodo del ritmo (una liquidación). */
export interface PayRunLine extends PayRunTemplateSnapshot {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly isArrears: boolean;
  readonly settlementId: string | null;
  readonly settlementNumber: string | null;
  readonly status: SettlementStatus | null;
  readonly payRunDate: string | null;
  readonly estimatedNet: number | null;
  readonly estimatedGross: number | null;
  readonly suggestedAdvanceDeduction: number | null;
  /** Viajes por crear; vacío si ya tiene pago. Con ellos se arman las claves de confirmación. */
  readonly tripIds: readonly string[];
  /** Viajes que paga la línea, también con el pago creado; `null` si no se saben. */
  readonly tripsCount?: number | null;
  readonly warnings: readonly SettlementCutWarning[];
  readonly effect: SettlementCutEffect | "created";
  readonly primaryReason: SettlementCutWarningCode | null;
  /**
   * QA-37 · atrasado sin pago creado y sin «Pagos en el sistema desde»: lo decide el API.
   * `undefined` = API aún no envía el campo; nunca bloquea.
   */
  readonly needsStartDate?: boolean;
  /** Ajustes autorizados que este pago suma; ya cuentan en los estimados. */
  readonly adjustmentCredits?: readonly AdjustmentCredit[];
}

export interface PayRunOperator extends PayRunTemplateSnapshot {
  readonly employeeId: string;
  readonly employeeFullName: string;
  readonly employmentType: string;
  readonly salaryType: string | null;
  readonly paymentMethod: PayRunPaymentMethod;
  readonly group: PayRunGroup;
  readonly lines: readonly PayRunLine[];
  /**
   * Día en que se le paga, en este corte o en el siguiente; `null` si ninguno le paga.
   * `undefined` = API aún no envía el campo.
   */
  readonly nextPayDate?: string | null;
  readonly arrearsPeriods: number;
  readonly estimatedNet: number;
  readonly suggestedAdvanceDeduction: number;
  readonly warnings: readonly PayRunWarning[];
  readonly primaryReason: PayRunWarningCode | null;
  /**
   * TB5-P3-4 · últimos 4 de CLABE (`clabe_last4`). `null` sin CLABE;
   * `undefined` = API aún no envía el campo. HB-T5: nunca la CLABE completa.
   */
  readonly clabeLast4?: string | null;
}

export interface PayRunActionCheck {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export interface PayRunActions {
  readonly singleStep: PayRunActionCheck;
  readonly submit: PayRunActionCheck;
  readonly approve: PayRunActionCheck;
  /** `selfRegisteredCount`: pagos (no operadores) que quedarían «Autorregistrado». */
  readonly disburse: PayRunActionCheck & { readonly selfRegisteredCount?: number };
}

/** Lo que falta crear al armar el corte (sin contar lo que ya tiene folio). */
export interface PayRunToCreate {
  readonly operatorsCount: number;
  readonly paymentsCount: number;
  readonly arrearsPaymentsCount: number;
  readonly estimatedTotal: number;
  readonly unknownAmountCount: number;
  readonly needsStartDate: boolean;
}

export interface PayRunSummary {
  readonly salaryPeriod: PayRunPeriod;
  readonly payDate: string;
  readonly payDateSource: "configured" | "period_end";
  readonly currentPeriod: { readonly periodStart: string; readonly periodEnd: string };
  /** Negativo = la fecha de pago ya pasó. */
  readonly daysToPay: number;
  readonly operatorsCount: number;
  readonly attentionCount: number;
  readonly estimatedTotal: number;
  readonly state: PayRunState;
  readonly nextPayDate: string;
  /** `undefined` = API anterior. */
  readonly toCreate?: PayRunToCreate;
}

export interface PayRunMethodTotal {
  readonly operatorsCount: number;
  readonly estimatedTotal: number;
}

/** Viajes completados sin pagar de periodos anteriores a la fecha (QA-43). */
export interface PayRunTripsBeforeStartDate {
  readonly tripsCount: number;
  readonly operators: ReadonlyArray<{
    readonly employeeId: string;
    readonly employeeFullName: string;
    readonly employmentType: string;
  }>;
}

export interface PayRunDetail extends PayRunSummary {
  readonly groups: Readonly<Record<PayRunGroup, readonly PayRunOperator[]>>;
  readonly totals: Readonly<Record<PayRunPaymentMethod, PayRunMethodTotal>>;
  readonly actions: PayRunActions;
  /** «Pagos en el sistema desde». `null` = sin fecha; `undefined` = API anterior. */
  readonly payRunsStartDate?: string | null;
  /** `null` = no hay viajes que avisar; `undefined` = API anterior. */
  readonly tripsBeforeStartDate?: PayRunTripsBeforeStartDate | null;
}

export interface PayRunAcknowledgement {
  employeeId: string;
  acknowledgeZeroKmTrips?: boolean;
  acknowledgeZeroFreightTrips?: boolean;
  acknowledgeNoRuleTrips?: boolean;
}

export interface PayRunWritePayload {
  payDate: string;
  employeeIds: string[];
  /** Solo `create`. */
  submitForApproval?: boolean;
  acknowledgements?: PayRunAcknowledgement[];
  advancesToApply?: Array<{
    employeeId: string;
    advanceId: string;
    amountToDeduct: number;
  }>;
  /** Semanas con conceptos escritos o sacadas del corte; ausente = ninguna. */
  lineAdjustments?: PayRunLineAdjustment[];
  /** Pagos que la persona vio; si se crearía otro, el API responde 409 (QA-41). */
  reviewedPayments?: PayRunReviewedPayment[];
}

export interface PayRunReviewedPayment {
  employeeId: string;
  periodStart: string;
  periodEnd: string;
}

export interface PayRunWrittenRow {
  readonly employeeId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly settlementId: string;
  readonly settlementNumber: string;
  readonly status: SettlementStatus;
  readonly netAmount: number;
}

export interface PayRunOmittedRow {
  readonly employeeId: string;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly reasonCode: string;
  readonly message: string;
}

export interface PayRunWriteResult {
  readonly created: readonly PayRunWrittenRow[];
  readonly existing: readonly PayRunWrittenRow[];
  readonly omitted: readonly PayRunOmittedRow[];
  /** Solo «Revisar y pagar». */
  readonly readyToRegister: readonly PayRunWrittenRow[];
  readonly idempotentReplay: boolean;
  readonly message?: string;
}

/** Avisos que se confirman con el pago (no hay que cambiar datos). */
export const PAY_RUN_ACK_CODES = {
  missing_ack_zero_km: "acknowledgeZeroKmTrips",
  missing_ack_zero_freight: "acknowledgeZeroFreightTrips",
  missing_ack_no_rule: "acknowledgeNoRuleTrips",
} as const satisfies Partial<Record<SettlementCutWarningCode, keyof PayRunAcknowledgement>>;

export type PayRunAckCode = keyof typeof PAY_RUN_ACK_CODES;

export function isPayRunAckCode(code: string): code is PayRunAckCode {
  return code in PAY_RUN_ACK_CODES;
}

/** Historial de corridas (addendum ADR-0085 F7, D7). */
export type PayRunHistoryState = "paid" | "partial" | "pending";

export interface PayRunHistoryRow {
  readonly salaryPeriod: PayRunPeriod;
  readonly payDate: string;
  /** Periodo ancla del corte (TB4-P3-2); no el span de atrasos. */
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly operatorsCount: number;
  readonly settlementsCount: number;
  /** Solo lo pagado, como `paidTotal`. `undefined` = API aún no envía el campo. */
  readonly paidCount?: number;
  readonly paidOperatorsCount?: number;
  readonly totalNet: number;
  readonly paidTotal: number;
  /** Fecha real de pago; solo cuando todo está pagado. */
  readonly paidOn: string | null;
  /** Días entre el día de pago y la fecha real; `null` si falta pagar. */
  readonly daysLate: number | null;
  readonly state: PayRunHistoryState;
}

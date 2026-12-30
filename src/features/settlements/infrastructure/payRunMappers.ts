/**
 * Mappers de la corrida del día de pago (API snake_case → dominio camelCase · F6).
 */

import { mapAdjustmentCredit, type ApiAdjustmentCreditRaw } from "./adjustmentsMappers";
import type { SettlementStatus } from "../domain/enums";
import type {
  SettlementCutEffect,
  SettlementCutWarning,
  SettlementCutWarningCode,
} from "../domain/settlementCut";
import type {
  PayRunActionCheck,
  PayRunDetail,
  PayRunGroup,
  PayRunHistoryRow,
  PayRunLine,
  PayRunMethodTotal,
  PayRunOmittedRow,
  PayRunOperator,
  PayRunPaymentMethod,
  PayRunPeriod,
  PayRunState,
  PayRunSummary,
  PayRunWarning,
  PayRunWarningCode,
  PayRunWriteResult,
  PayRunWrittenRow,
} from "../domain/payRun";

interface ApiWarningRaw {
  code: string;
  message: string;
}

export interface ApiPayRunTemplateRaw {
  template_name?: string | null;
  template_version?: number | string | null;
  previous_template_name?: string | null;
  previous_template_version?: number | string | null;
}

export interface ApiPayRunLineRaw extends ApiPayRunTemplateRaw {
  period_start: string;
  period_end: string;
  is_arrears: boolean;
  settlement_id: string | null;
  settlement_number: string | null;
  status: string | null;
  pay_run_date: string | null;
  estimated_net: number | string | null;
  estimated_gross: number | string | null;
  suggested_advance_deduction: number | string | null;
  trip_ids: string[] | null;
  /** Aditivo ST-10. */
  trips_count?: number | null;
  warnings: ApiWarningRaw[] | null;
  effect: string;
  primary_reason: string | null;
  /** Aditivo QA-37. */
  needs_start_date?: boolean;
  adjustment_credits?: ApiAdjustmentCreditRaw[] | null;
}

export interface ApiPayRunOperatorRaw extends ApiPayRunTemplateRaw {
  employee_id: string;
  employee_full_name: string;
  employment_type: string;
  salary_type: string | null;
  payment_method: string;
  group: string;
  lines: ApiPayRunLineRaw[];
  /** Aditivo ST-16. */
  next_pay_date?: string | null;
  arrears_periods: number;
  estimated_net: number | string;
  suggested_advance_deduction: number | string;
  warnings: ApiWarningRaw[] | null;
  primary_reason: string | null;
  /** Aditivo TB5-P3-4 · HB-T5. */
  clabe_last4?: string | null;
}

export interface ApiPayRunSummaryRaw {
  salary_period: string;
  pay_date: string;
  pay_date_source: string;
  current_period: { period_start: string; period_end: string };
  days_to_pay: number;
  operators_count: number;
  attention_count: number;
  estimated_total: number | string;
  state: string;
  next_pay_date: string;
  to_create?: {
    operators_count: number;
    payments_count: number;
    arrears_payments_count: number;
    estimated_total: number | string;
    unknown_amount_count: number;
    needs_start_date: boolean;
  };
}

interface ApiActionCheckRaw {
  allowed: boolean;
  reason: string | null;
}

export interface ApiPayRunDetailRaw extends ApiPayRunSummaryRaw {
  groups: Partial<Record<PayRunGroup, ApiPayRunOperatorRaw[]>>;
  totals: Partial<
    Record<PayRunPaymentMethod, { operators_count: number; estimated_total: number | string }>
  >;
  actions: {
    single_step: ApiActionCheckRaw;
    submit: ApiActionCheckRaw;
    approve: ApiActionCheckRaw;
    disburse: ApiActionCheckRaw & { self_registered_count?: number };
  };
  /** Aditivo QA-37. */
  pay_runs_start_date?: string | null;
  /** Aditivo QA-43. */
  trips_before_start_date?: {
    trips_count: number;
    operators: Array<{
      employee_id: string;
      employee_full_name: string;
      employment_type: string;
    }>;
  } | null;
}

interface ApiWrittenRowRaw {
  employee_id: string;
  period_start: string;
  period_end: string;
  settlement_id: string;
  settlement_number: string;
  status: string;
  net_amount: number | string;
}

interface ApiOmittedRowRaw {
  employee_id: string;
  period_start: string | null;
  period_end: string | null;
  reason_code: string;
  message: string;
}

export interface ApiPayRunWriteRaw {
  created: ApiWrittenRowRaw[];
  existing: ApiWrittenRowRaw[];
  omitted: ApiOmittedRowRaw[];
  ready_to_register?: ApiWrittenRowRaw[];
  idempotent_replay: boolean;
}

function toNumber(value: number | string | null | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapCutWarnings(raw: ApiWarningRaw[] | null | undefined): SettlementCutWarning[] {
  return (raw ?? []).map((warning) => ({
    code: warning.code as SettlementCutWarningCode,
    message: warning.message,
  }));
}

function mapRunWarnings(raw: ApiWarningRaw[] | null | undefined): PayRunWarning[] {
  return (raw ?? []).map((warning) => ({
    code: warning.code as PayRunWarningCode,
    message: warning.message,
  }));
}

function mapTemplateSnapshot(raw: ApiPayRunTemplateRaw | null | undefined) {
  const name =
    typeof raw?.template_name === "string" && raw.template_name.trim()
      ? raw.template_name.trim()
      : null;
  const previousName =
    typeof raw?.previous_template_name === "string" && raw.previous_template_name.trim()
      ? raw.previous_template_name.trim()
      : null;
  return {
    templateName: name,
    templateVersion: name ? toNullableNumber(raw?.template_version) : null,
    previousTemplateName: previousName,
    previousTemplateVersion: previousName
      ? toNullableNumber(raw?.previous_template_version)
      : null,
  };
}

export function mapPayRunLine(raw: ApiPayRunLineRaw): PayRunLine {
  return {
    periodStart: raw.period_start,
    periodEnd: raw.period_end,
    isArrears: Boolean(raw.is_arrears),
    settlementId: raw.settlement_id ?? null,
    settlementNumber: raw.settlement_number ?? null,
    status: (raw.status as SettlementStatus | null) ?? null,
    payRunDate: raw.pay_run_date ?? null,
    estimatedNet: toNullableNumber(raw.estimated_net),
    estimatedGross: toNullableNumber(raw.estimated_gross),
    suggestedAdvanceDeduction: toNullableNumber(raw.suggested_advance_deduction),
    tripIds: raw.trip_ids ?? [],
    ...(raw.trips_count !== undefined ? { tripsCount: raw.trips_count } : {}),
    warnings: mapCutWarnings(raw.warnings),
    effect: raw.effect as SettlementCutEffect | "created",
    primaryReason: (raw.primary_reason as SettlementCutWarningCode | null) ?? null,
    ...(raw.needs_start_date !== undefined
      ? { needsStartDate: raw.needs_start_date === true }
      : {}),
    ...(raw.adjustment_credits?.length
      ? { adjustmentCredits: raw.adjustment_credits.map(mapAdjustmentCredit) }
      : {}),
    ...mapTemplateSnapshot(raw),
  };
}

export function mapPayRunOperator(raw: ApiPayRunOperatorRaw): PayRunOperator {
  return {
    employeeId: raw.employee_id,
    employeeFullName: raw.employee_full_name,
    employmentType: raw.employment_type,
    salaryType: raw.salary_type ?? null,
    paymentMethod: raw.payment_method === "cash" ? "cash" : "bank_transfer",
    group: raw.group as PayRunGroup,
    lines: (raw.lines ?? []).map(mapPayRunLine),
    ...(raw.next_pay_date !== undefined ? { nextPayDate: raw.next_pay_date } : {}),
    arrearsPeriods: Number(raw.arrears_periods) || 0,
    estimatedNet: toNumber(raw.estimated_net),
    suggestedAdvanceDeduction: toNumber(raw.suggested_advance_deduction),
    warnings: mapRunWarnings(raw.warnings),
    primaryReason: (raw.primary_reason as PayRunWarningCode | null) ?? null,
    ...(raw.clabe_last4 !== undefined
      ? {
          clabeLast4:
            raw.clabe_last4 === null || String(raw.clabe_last4).trim() === ""
              ? null
              : String(raw.clabe_last4).trim().slice(-4),
        }
      : {}),
    ...mapTemplateSnapshot(raw),
  };
}

export function mapPayRunSummary(raw: ApiPayRunSummaryRaw): PayRunSummary {
  return {
    salaryPeriod: raw.salary_period as PayRunPeriod,
    payDate: raw.pay_date,
    payDateSource: raw.pay_date_source === "configured" ? "configured" : "period_end",
    currentPeriod: {
      periodStart: raw.current_period.period_start,
      periodEnd: raw.current_period.period_end,
    },
    daysToPay: Number(raw.days_to_pay) || 0,
    operatorsCount: Number(raw.operators_count) || 0,
    attentionCount: Number(raw.attention_count) || 0,
    estimatedTotal: toNumber(raw.estimated_total),
    state: raw.state as PayRunState,
    nextPayDate: raw.next_pay_date,
    ...(raw.to_create
      ? {
          toCreate: {
            operatorsCount: Number(raw.to_create.operators_count) || 0,
            paymentsCount: Number(raw.to_create.payments_count) || 0,
            arrearsPaymentsCount: Number(raw.to_create.arrears_payments_count) || 0,
            estimatedTotal: toNumber(raw.to_create.estimated_total),
            unknownAmountCount: Number(raw.to_create.unknown_amount_count) || 0,
            needsStartDate: raw.to_create.needs_start_date === true,
          },
        }
      : {}),
  };
}

function mapCheck(raw: ApiActionCheckRaw | undefined): PayRunActionCheck {
  return { allowed: raw?.allowed === true, reason: raw?.reason ?? null };
}

function mapMethodTotal(
  raw: { operators_count: number; estimated_total: number | string } | undefined,
): PayRunMethodTotal {
  return {
    operatorsCount: Number(raw?.operators_count) || 0,
    estimatedTotal: toNumber(raw?.estimated_total),
  };
}

export function mapPayRunDetail(raw: ApiPayRunDetailRaw): PayRunDetail {
  const group = (key: PayRunGroup) => (raw.groups?.[key] ?? []).map(mapPayRunOperator);
  return {
    ...mapPayRunSummary(raw),
    groups: { attention: group("attention"), ready: group("ready"), excluded: group("excluded") },
    totals: {
      bank_transfer: mapMethodTotal(raw.totals?.bank_transfer),
      cash: mapMethodTotal(raw.totals?.cash),
    },
    actions: {
      singleStep: mapCheck(raw.actions?.single_step),
      submit: mapCheck(raw.actions?.submit),
      approve: mapCheck(raw.actions?.approve),
      disburse: {
        ...mapCheck(raw.actions?.disburse),
        selfRegisteredCount: Number(raw.actions?.disburse?.self_registered_count) || 0,
      },
    },
    ...(raw.pay_runs_start_date !== undefined
      ? { payRunsStartDate: raw.pay_runs_start_date }
      : {}),
    ...(raw.trips_before_start_date !== undefined
      ? {
          tripsBeforeStartDate: raw.trips_before_start_date && {
            tripsCount: raw.trips_before_start_date.trips_count,
            operators: raw.trips_before_start_date.operators.map((operator) => ({
              employeeId: operator.employee_id,
              employeeFullName: operator.employee_full_name,
              employmentType: operator.employment_type,
            })),
          },
        }
      : {}),
  };
}

function mapWrittenRow(raw: ApiWrittenRowRaw): PayRunWrittenRow {
  return {
    employeeId: raw.employee_id,
    periodStart: raw.period_start,
    periodEnd: raw.period_end,
    settlementId: raw.settlement_id,
    settlementNumber: raw.settlement_number,
    status: raw.status as SettlementStatus,
    netAmount: toNumber(raw.net_amount),
  };
}

function mapOmittedRow(raw: ApiOmittedRowRaw): PayRunOmittedRow {
  return {
    employeeId: raw.employee_id,
    periodStart: raw.period_start ?? null,
    periodEnd: raw.period_end ?? null,
    reasonCode: raw.reason_code,
    message: raw.message,
  };
}

export function mapPayRunWriteResult(raw: ApiPayRunWriteRaw, message?: string): PayRunWriteResult {
  return {
    created: (raw.created ?? []).map(mapWrittenRow),
    existing: (raw.existing ?? []).map(mapWrittenRow),
    omitted: (raw.omitted ?? []).map(mapOmittedRow),
    readyToRegister: (raw.ready_to_register ?? []).map(mapWrittenRow),
    idempotentReplay: raw.idempotent_replay === true,
    ...(message ? { message } : {}),
  };
}

export interface ApiPayRunHistoryRowRaw {
  salary_period: PayRunPeriod;
  pay_date: string;
  /** TB4-P3-2: periodo ancla del corte (YYYY-MM-DD). */
  period_start: string;
  period_end: string;
  operators_count: number | string;
  settlements_count: number | string;
  /** Aditivos ST-17. */
  paid_count?: number;
  paid_operators_count?: number;
  total_net: number | string;
  paid_total: number | string;
  paid_on: string | null;
  days_late: number | null;
  state: PayRunHistoryRow["state"];
}

export function mapPayRunHistoryRow(raw: ApiPayRunHistoryRowRaw): PayRunHistoryRow {
  return {
    salaryPeriod: raw.salary_period,
    payDate: raw.pay_date,
    periodStart: String(raw.period_start).slice(0, 10),
    periodEnd: String(raw.period_end).slice(0, 10),
    operatorsCount: Number(raw.operators_count) || 0,
    settlementsCount: Number(raw.settlements_count) || 0,
    ...(raw.paid_count !== undefined ? { paidCount: Number(raw.paid_count) } : {}),
    ...(raw.paid_operators_count !== undefined
      ? { paidOperatorsCount: Number(raw.paid_operators_count) }
      : {}),
    totalNet: Number(raw.total_net) || 0,
    paidTotal: Number(raw.paid_total) || 0,
    paidOn: raw.paid_on ?? null,
    daysLate: raw.days_late === null || raw.days_late === undefined ? null : Number(raw.days_late),
    state: raw.state,
  };
}

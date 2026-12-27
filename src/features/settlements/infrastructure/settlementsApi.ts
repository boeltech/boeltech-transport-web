import { apiClient } from "@shared/api";
import type { ApiSingleResponse, MappedPaginatedResult } from "@shared/api";
import type {
  ApprovalDecisionOutcome,
  ApprovalGuards,
  ApprovalReturnReasonCode,
} from "@features/approvals";
import type {
  AdvancePeriodDeductionPlan,
  CompensationAgreement,
  DriverAdvance,
  DriverSettlement,
  OperatorPaymentReadiness,
  OperatorPaymentReadinessSummary,
  SettlementPreview,
  SettlementsNavBadges,
  SettlementWorkbenchData,
  TenantSettlementSettings,
  SettlementPaySchedule,
  UpdateDriverAdvanceResult,
  UpdateSettlementResult,
} from "../domain/entities";
import type {
  BatchApproveSettlementsPayload,
  BatchDisburseSettlementsPayload,
  BatchRejectSettlementsPayload,
  SettlementBatchActionResult,
} from "../domain/settlementBatch";
import type {
  AdvanceStatus,
  OperatorPaymentAttentionFilter,
  OperatorPaymentStatusFilter,
  SettlementStatus,
} from "../domain/enums";
import type {
  AdjustmentAmounts,
  AdjustmentContext,
  AdjustmentPreview,
  AdjustmentWritePayload,
} from "../domain/settlementAdjustments";
import {
  mapAdjustmentContext,
  mapAdjustmentPreview,
  toAdjustmentAmountsBody,
  toAdjustmentWriteBody,
  type ApiAdjustmentContextRaw,
  type ApiAdjustmentPreviewRaw,
} from "./adjustmentsMappers";
import type { ManualSettlementItemInput } from "../domain/settlementTotals";
import type {
  PayRunDetail,
  PayRunExportFormat,
  PayRunHistoryRow,
  PayRunOperator,
  PayRunPeriod,
  PayRunSummary,
  PayRunWritePayload,
  PayRunWriteResult,
} from "../domain/payRun";
import type { PayRunLineAdjustment } from "../domain/payRunAdjustments";
import type {
  ExternalTripCandidate,
  ExternalTripPayment,
  MarkTripsPaidOutsideInput,
  VoidedPeriodDeclaration,
} from "../domain/externalPayments";
import {
  mapExternalTripCandidate,
  mapExternalTripPayment,
  mapVoidedPeriodDeclaration,
  toExternalPeriodPaymentQuery,
  type ApiExternalTripCandidateRaw,
  type ApiExternalTripPaymentRaw,
  type ApiVoidedPeriodDeclarationRaw,
} from "./externalPaymentsMappers";
import {
  mapPayRunDetail,
  mapPayRunHistoryRow,
  mapPayRunOperator,
  type ApiPayRunHistoryRowRaw,
  mapPayRunSummary,
  mapPayRunWriteResult,
  type ApiPayRunDetailRaw,
  type ApiPayRunOperatorRaw,
  type ApiPayRunSummaryRaw,
  type ApiPayRunWriteRaw,
} from "./payRunMappers";
import {
  mapAgreement,
  mapAdvance,
  mapAdvancePeriodDeductionPlan,
  mapSettlement,
  mapSettlementPreview,
  mapListAdvancesResponse,
  mapListOperatorsResponse,
  type ApiOperatorPaymentReadinessSummaryRaw,
  mapListSettlementsResponse,
  mapNavBadgesResponse,
  mapWorkbenchResponse,
  mapSettlementSettings,
  mapSettlementBatchActionResult,
  type ApiAdvancePeriodDeductionPlanRaw,
  type ApiCompensationAgreementRaw,
  type ApiDriverAdvanceRaw,
  type ApiDriverSettlementRaw,
  type ApiOperatorPaymentReadinessRaw,
  type ApiPaginationRaw,
  type ApiSettlementBatchActionRaw,
  type ApiSettlementPreviewRaw,
  type ApiTenantSettlementSettingsRaw,
} from "./mappers";
import type {
  CompensationAgreementFormData,
  DriverAdvanceFormData,
  CreateSettlementFormData,
  DisburseSettlementFormData,
  PreviewSettlementQueryParams,
} from "../presentation/validation/settlementSchemas";

const BASE_ENDPOINT = "/settlements";

export interface CreateComplementPayload {
  employeeId: string;
  periodStart: string;
  periodEnd: string;
  motive: "finiquito" | null;
  items: ReadonlyArray<{ description: string; amount: number; tripId: string | null }>;
  notes: string | null;
  submitForApproval: boolean;
}

/** El API da hasta 60 s a cada PDF; el límite general de 30 s cortaría los cortes grandes. */
const DOCUMENT_TIMEOUT_MS = 120_000;

const PERIOD_FILE_LABEL: Record<PayRunPeriod, string> = {
  weekly: "semanal",
  biweekly: "quincenal",
  monthly: "mensual",
};

function toGuardsBody(guards?: ApprovalGuards): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (guards?.expectedStep !== undefined) body.expected_step = guards.expectedStep;
  if (guards?.expectedRevision) body.expected_revision = guards.expectedRevision;
  if (guards?.deductionNoticeSeen) body.deduction_notice_seen = guards.deductionNoticeSeen;
  return body;
}

export interface ApproveAdvanceResult {
  advance: DriverAdvance;
  outcome?: Extract<ApprovalDecisionOutcome, "approved" | "step_signed">;
}

export interface UpdateDriverAdvancePayload {
  /** Solo en borrador (D17). */
  employeeId?: string;
  amount?: number;
  category?: string;
  paymentMethod?: string;
  tripId?: string | null;
  bankReference?: string | null;
  notes?: string | null;
  expectedStatus: AdvanceStatus;
}

export interface ApproveSettlementResult {
  settlement: DriverSettlement;
  outcome?: Extract<ApprovalDecisionOutcome, "approved" | "step_signed">;
}

/** ADR-0085 E10: cada lista reemplaza su conjunto; `expected_status` es la guarda. */
export interface UpdateSettlementPayload {
  notes?: string | null;
  customItems?: ManualSettlementItemInput[];
  /** Solo en borrador sin anticipos reservados. */
  advancesToApply?: { advanceId: string; amountToDeduct: number }[];
  expectedStatus: SettlementStatus;
}

/** Cuerpo estricto del API: `is_deduction` solo cuando el tipo no lo deriva. */
function toManualItemBody(item: ManualSettlementItemInput) {
  return {
    item_type: item.itemType,
    description: item.description.trim(),
    amount: item.amount,
    ...(item.itemType === "adjustment" ? { is_deduction: item.isDeduction === true } : {}),
    ...(item.tripId ? { trip_id: item.tripId } : {}),
  };
}

/** Una semana sacada va sin conceptos; `is_deduction` solo en las restas. */
function toLineAdjustmentBody(line: PayRunLineAdjustment) {
  return {
    employee_id: line.employeeId,
    period_start: line.periodStart,
    period_end: line.periodEnd,
    ...(line.exclude
      ? { exclude: true }
      : {
          custom_items: (line.customItems ?? []).map((item) => ({
            item_type: item.itemType,
            description: item.description.trim(),
            amount: item.amount,
            ...(item.itemType === "adjustment"
              ? { is_deduction: item.isDeduction === true }
              : {}),
          })),
        }),
  };
}

/** ADR-0085 E11 punto 9: «Pago de reembolsos» — sin viajes ni período (lo fija el servidor). */
export interface CreateReimbursementSettlementPayload {
  employeeId: string;
  confirmedReimbursementExpenseIds: string[];
  advancesToApply: { advanceId: string; amountToDeduct: number }[];
  customItems: ManualSettlementItemInput[];
  notes?: string;
  submitForApproval: boolean;
}

export interface ListSettlementsParams {
  employeeId?: string;
  /** Sucursal del operador (employees.branch_id). */
  branchId?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  /** Addendum ADR-0085 F7: pagos de una corrida. */
  payRunDate?: string;
  /** TB4-P3-3 · filtro fuera de ciclo. */
  motive?: "finiquito" | "adjustment" | "reimbursement";
  /** Con `status: "rejected"`: sin los que otro folio ya pagó. */
  excludeCovered?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ListAdvancesParams {
  employeeId?: string;
  tripId?: string;
  status?: string;
  category?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface ListWorkbenchParams {
  employeeId?: string;
  branchId?: string;
  includeContractors?: boolean;
}

export interface ListExternalTripPaymentsParams {
  search?: string;
  paidFrom?: string;
  paidTo?: string;
  page?: number;
  pageSize?: number;
}

interface ApiPageRaw<T> {
  data: T[];
  pagination: { total: number; page: number; pageSize: number; totalPages: number };
}

const CANDIDATES_PAGE_SIZE = 100;

export interface ListOperatorsParams {
  attention?: OperatorPaymentAttentionFilter;
  /** C4: `no_template` | `scheduled` (junto a `attention`). */
  status?: OperatorPaymentStatusFilter;
  includeContractors?: boolean;
  page?: number;
  pageSize?: number;
}

export const settlementsApi = {
  getSettings: async (): Promise<TenantSettlementSettings> => {
    const response = await apiClient.get<ApiSingleResponse<ApiTenantSettlementSettingsRaw>>(
      `${BASE_ENDPOINT}/settings`,
    );
    return mapSettlementSettings(response.data);
  },

  // ==========================================================================
  // AGREEMENTS
  // ==========================================================================
  listAgreements: async (employeeId?: string): Promise<CompensationAgreement[]> => {
    const params = employeeId ? { employee_id: employeeId } : undefined;
    const response = await apiClient.get<{ data: ApiCompensationAgreementRaw[] }>(
      `${BASE_ENDPOINT}/agreements`,
      { params },
    );
    return response.data.map(mapAgreement);
  },

  createAgreement: async (
    payload: CompensationAgreementFormData,
  ): Promise<CompensationAgreement> => {
    const cleanedPayload = {
      ...payload,
      effectiveTo: payload.effectiveTo?.trim() ? payload.effectiveTo.trim() : undefined,
      notes: payload.notes?.trim() ? payload.notes.trim() : undefined,
    };
    const response = await apiClient.post<ApiSingleResponse<ApiCompensationAgreementRaw>>(
      `${BASE_ENDPOINT}/agreements`,
      cleanedPayload,
    );
    return mapAgreement(response.data);
  },

  updateAgreement: async (
    id: string,
    payload: { isActive?: boolean; effectiveTo?: string },
  ): Promise<CompensationAgreement> => {
    const response = await apiClient.patch<ApiSingleResponse<ApiCompensationAgreementRaw>>(
      `${BASE_ENDPOINT}/agreements/${id}`,
      payload,
    );
    return mapAgreement(response.data);
  },

  deleteAgreement: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE_ENDPOINT}/agreements/${id}`);
  },

  // ==========================================================================
  // ADVANCES
  // ==========================================================================
  listAdvances: async (
    params: ListAdvancesParams,
  ): Promise<MappedPaginatedResult<DriverAdvance>> => {
    const queryParams: Record<string, string> = {
      page: String(params.page ?? 1),
      page_size: String(params.pageSize ?? 25),
    };
    if (params.employeeId) queryParams.employee_id = params.employeeId;
    if (params.tripId) queryParams.trip_id = params.tripId;
    if (params.status) queryParams.status = params.status;
    if (params.category) queryParams.category = params.category;
    if (params.fromDate) queryParams.from_date = params.fromDate;
    if (params.toDate) queryParams.to_date = params.toDate;
    if (params.search) queryParams.search = params.search;

    const response = await apiClient.get<{
      data: ApiDriverAdvanceRaw[];
      pagination: ApiPaginationRaw;
    }>(`${BASE_ENDPOINT}/advances`, { params: queryParams });

    return mapListAdvancesResponse(response);
  },

  getAdvanceById: async (id: string): Promise<DriverAdvance> => {
    const response = await apiClient.get<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances/${id}`,
    );
    return mapAdvance(response.data);
  },

  createAdvance: async (payload: DriverAdvanceFormData): Promise<DriverAdvance> => {
    const cleanedPayload = {
      ...payload,
      tripId: payload.tripId?.trim() ? payload.tripId.trim() : undefined,
      bankReference: payload.bankReference?.trim() ? payload.bankReference.trim() : undefined,
      notes: payload.notes?.trim() ? payload.notes.trim() : undefined,
    };
    const response = await apiClient.post<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances`,
      cleanedPayload,
    );
    return mapAdvance(response.data);
  },

  submitAdvance: async (id: string): Promise<DriverAdvance> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances/${id}/submit`,
    );
    return mapAdvance(response.data);
  },

  approveAdvance: async (
    id: string,
    guards?: ApprovalGuards,
  ): Promise<ApproveAdvanceResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiDriverAdvanceRaw & { approval_outcome?: string | null }>
    >(`${BASE_ENDPOINT}/advances/${id}/approve`, toGuardsBody(guards));
    const outcome = response.data.approval_outcome;
    return {
      advance: mapAdvance(response.data),
      outcome:
        outcome === "approved" || outcome === "step_signed" ? outcome : undefined,
    };
  },

  rejectAdvance: async (
    id: string,
    reason: string,
    guards?: ApprovalGuards,
  ): Promise<DriverAdvance> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances/${id}/reject`,
      { reason, ...toGuardsBody(guards) },
    );
    return mapAdvance(response.data);
  },

  returnAdvance: async (
    id: string,
    input: { reason: string; reasonCode: ApprovalReturnReasonCode; guards?: ApprovalGuards },
  ): Promise<DriverAdvance> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances/${id}/return`,
      { reason: input.reason, reason_code: input.reasonCode, ...toGuardsBody(input.guards) },
    );
    return mapAdvance(response.data);
  },

  /** ADR-0099 D17: `expected_status` es la guarda; el API decide el efecto en la autorización. */
  updateAdvance: async (
    id: string,
    payload: UpdateDriverAdvancePayload,
  ): Promise<UpdateDriverAdvanceResult> => {
    const response = await apiClient.patch<{
      data: ApiDriverAdvanceRaw;
      message?: string;
      meta?: { approval_effect?: string; changes?: string[] };
    }>(`${BASE_ENDPOINT}/advances/${id}`, {
      ...(payload.employeeId !== undefined ? { employee_id: payload.employeeId } : {}),
      ...(payload.amount !== undefined ? { amount: payload.amount } : {}),
      ...(payload.category !== undefined ? { category: payload.category } : {}),
      ...(payload.paymentMethod !== undefined ? { payment_method: payload.paymentMethod } : {}),
      ...(payload.tripId !== undefined ? { trip_id: payload.tripId } : {}),
      ...(payload.bankReference !== undefined ? { bank_reference: payload.bankReference } : {}),
      ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
      expected_status: payload.expectedStatus,
    });
    const effect = response.meta?.approval_effect;
    return {
      advance: mapAdvance(response.data),
      approvalEffect:
        effect === "flow_restarted" || effect === "reapproval_required" ? effect : "none",
      changes: response.meta?.changes ?? [],
    };
  },

  cancelAdvance: async (id: string, reason?: string): Promise<DriverAdvance> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances/${id}/cancel`,
      reason ? { reason } : {},
    );
    return mapAdvance(response.data);
  },

  disburseAdvance: async (
    id: string,
    payload: { paymentMethod?: string; bankReference?: string; disbursedAt?: string },
  ): Promise<DriverAdvance> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverAdvanceRaw>>(
      `${BASE_ENDPOINT}/advances/${id}/disburse`,
      payload,
    );
    return mapAdvance(response.data);
  },

  // ==========================================================================
  // SETTLEMENTS & PREVIEW
  // ==========================================================================
  /** GET /settlements/operators — readiness agregado (F3 / TEC §C.3 + C4). */
  listOperators: async (
    params: ListOperatorsParams = {},
  ): Promise<
    MappedPaginatedResult<OperatorPaymentReadiness> & {
      summary: OperatorPaymentReadinessSummary;
    }
  > => {
    const queryParams: Record<string, string> = {
      attention: params.attention ?? "all",
      page: String(params.page ?? 1),
      page_size: String(params.pageSize ?? 25),
    };
    if (params.status) {
      queryParams.status = params.status;
    }
    if (params.includeContractors) {
      queryParams.include_contractors = "true";
    }

    const response = await apiClient.get<{
      data: ApiOperatorPaymentReadinessRaw[];
      pagination: ApiPaginationRaw;
      summary?: ApiOperatorPaymentReadinessSummaryRaw | null;
    }>(`${BASE_ENDPOINT}/operators`, { params: queryParams });

    return mapListOperatorsResponse(response);
  },

  getWorkbench: async (
    params: ListWorkbenchParams = {},
  ): Promise<SettlementWorkbenchData> => {
    const queryParams: Record<string, string> = {};
    if (params.employeeId) queryParams.employee_id = params.employeeId;
    if (params.branchId) queryParams.branch_id = params.branchId;
    if (params.includeContractors) {
      queryParams.include_contractors = "true";
    }

    const response = await apiClient.get<{ data: unknown }>(
      `${BASE_ENDPOINT}/workbench`,
      { params: queryParams },
    );
    return mapWorkbenchResponse(response.data);
  },

  /** GET /settlements/nav-badges — TEC §C.4 / F4 */
  getNavBadges: async (): Promise<SettlementsNavBadges> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${BASE_ENDPOINT}/nav-badges`,
    );
    return mapNavBadgesResponse(response.data);
  },

  /** PUT /settlements/advances/:id/period-deduction-plan — P10 / TEC §C.9 */
  setAdvancePeriodDeductionPlan: async (
    id: string,
    amountPerPeriod: number,
  ): Promise<AdvancePeriodDeductionPlan> => {
    const response = await apiClient.put<{
      data: ApiAdvancePeriodDeductionPlanRaw;
      message?: string;
    }>(`${BASE_ENDPOINT}/advances/${id}/period-deduction-plan`, {
      amount_per_period: amountPerPeriod,
    });
    return mapAdvancePeriodDeductionPlan(response.data);
  },

  previewSettlement: async (
    params: PreviewSettlementQueryParams,
  ): Promise<SettlementPreview> => {
    const queryParams: Record<string, string> = {
      employee_id: params.employeeId,
      period_start: params.periodStart,
      period_end: params.periodEnd,
    };
    if (params.tripIds && params.tripIds.length > 0) {
      queryParams.trip_ids = params.tripIds.join(",");
    }
    if (params.externalPeriodPayment) {
      Object.assign(queryParams, toExternalPeriodPaymentQuery(params.externalPeriodPayment));
    }

    const response = await apiClient.get<ApiSingleResponse<ApiSettlementPreviewRaw>>(
      `${BASE_ENDPOINT}/preview`,
      { params: queryParams },
    );
    return mapSettlementPreview(response.data);
  },

  previewReimbursementSettlement: async (employeeId: string): Promise<SettlementPreview> => {
    const response = await apiClient.get<ApiSingleResponse<ApiSettlementPreviewRaw>>(
      `${BASE_ENDPOINT}/preview`,
      { params: { employee_id: employeeId, settlement_kind: "reimbursement_only" } },
    );
    return mapSettlementPreview(response.data);
  },

  listSettlements: async (
    params: ListSettlementsParams,
  ): Promise<MappedPaginatedResult<DriverSettlement>> => {
    const queryParams: Record<string, string> = {
      page: String(params.page ?? 1),
      page_size: String(params.pageSize ?? 25),
    };
    if (params.employeeId) queryParams.employee_id = params.employeeId;
    if (params.branchId) queryParams.branch_id = params.branchId;
    if (params.status) queryParams.status = params.status;
    if (params.fromDate) queryParams.from_date = params.fromDate;
    if (params.toDate) queryParams.to_date = params.toDate;
    if (params.payRunDate) queryParams.pay_run_date = params.payRunDate;
    if (params.search) queryParams.search = params.search;
    if (params.motive) queryParams.motive = params.motive;
    if (params.excludeCovered) queryParams.exclude_covered = "true";

    const response = await apiClient.get<{
      data: ApiDriverSettlementRaw[];
      pagination: ApiPaginationRaw;
    }>(BASE_ENDPOINT, { params: queryParams });

    return mapListSettlementsResponse(response);
  },

  getSettlementById: async (id: string): Promise<DriverSettlement> => {
    const response = await apiClient.get<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${id}`,
    );
    return mapSettlement(response.data);
  },

  createSettlement: async (
    payload: CreateSettlementFormData,
  ): Promise<DriverSettlement> => {
    const cleanedPayload = {
      ...payload,
      customItems: (payload.customItems ?? []).map(toManualItemBody),
      notes: payload.notes?.trim() ? payload.notes.trim() : undefined,
      motive: payload.motive ?? undefined,
    };
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      BASE_ENDPOINT,
      cleanedPayload,
    );
    return mapSettlement(response.data);
  },

  createReimbursementSettlement: async (
    payload: CreateReimbursementSettlementPayload,
  ): Promise<DriverSettlement> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      BASE_ENDPOINT,
      {
        settlementKind: "reimbursement_only",
        employeeId: payload.employeeId,
        confirmedReimbursementExpenseIds: payload.confirmedReimbursementExpenseIds,
        advancesToApply: payload.advancesToApply,
        customItems: payload.customItems.map(toManualItemBody),
        notes: payload.notes?.trim() ? payload.notes.trim() : undefined,
        submitForApproval: payload.submitForApproval,
      },
    );
    return mapSettlement(response.data);
  },

  /** Complemento o finiquito: solo conceptos escritos (Idempotency-Key UUID obligatorio). */
  createComplementSettlement: async (
    payload: CreateComplementPayload,
    idempotencyKey: string,
  ): Promise<DriverSettlement> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      BASE_ENDPOINT,
      {
        settlement_kind: "complement",
        employee_id: payload.employeeId,
        period_start: payload.periodStart,
        period_end: payload.periodEnd,
        motive: payload.motive,
        custom_items: payload.items.map((item) => ({
          item_type: "bonus",
          description: item.description,
          amount: item.amount,
          ...(item.tripId ? { trip_id: item.tripId } : {}),
        })),
        ...(payload.notes ? { notes: payload.notes } : {}),
        submit_for_approval: payload.submitForApproval,
      },
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return mapSettlement(response.data);
  },

  // Ajustar un pago ya hecho
  getAdjustmentContext: async (settlementId: string): Promise<AdjustmentContext> => {
    const response = await apiClient.get<ApiSingleResponse<ApiAdjustmentContextRaw>>(
      `${BASE_ENDPOINT}/${settlementId}/adjustment-context`,
    );
    return mapAdjustmentContext(response.data);
  },

  /** Diferencia y plan de descuento. No escribe. */
  previewAdjustment: async (
    settlementId: string,
    amounts: AdjustmentAmounts,
  ): Promise<AdjustmentPreview> => {
    const response = await apiClient.post<ApiSingleResponse<ApiAdjustmentPreviewRaw>>(
      `${BASE_ENDPOINT}/${settlementId}/adjustments/preview`,
      toAdjustmentAmountsBody(amounts),
    );
    return mapAdjustmentPreview(response.data);
  },

  /** Idempotency-Key UUID obligatorio. */
  createAdjustment: async (
    settlementId: string,
    payload: AdjustmentWritePayload,
    idempotencyKey: string,
  ): Promise<DriverSettlement> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${settlementId}/adjustments`,
      toAdjustmentWriteBody(payload),
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return mapSettlement(response.data);
  },

  /** Solo en borrador; `adjustmentId` es el folio del ajuste, no el del pago original. */
  updateAdjustment: async (
    adjustmentId: string,
    payload: AdjustmentWritePayload,
  ): Promise<DriverSettlement> => {
    const response = await apiClient.patch<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${adjustmentId}/adjustment`,
      toAdjustmentWriteBody(payload),
    );
    return mapSettlement(response.data);
  },

  /** ADR-0085 E10: corregir partidas manuales, anticipos (borrador) y notas. */
  updateSettlement: async (
    id: string,
    payload: UpdateSettlementPayload,
  ): Promise<UpdateSettlementResult> => {
    const response = await apiClient.patch<{
      data: ApiDriverSettlementRaw;
      message?: string;
      meta?: { approval_effect?: string; changes?: string[] };
    }>(`${BASE_ENDPOINT}/${id}`, {
      ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
      ...(payload.customItems !== undefined
        ? { custom_items: payload.customItems.map(toManualItemBody) }
        : {}),
      ...(payload.advancesToApply !== undefined
        ? {
            advances_to_apply: payload.advancesToApply.map((advance) => ({
              advance_id: advance.advanceId,
              amount_to_deduct: advance.amountToDeduct,
            })),
          }
        : {}),
      expected_status: payload.expectedStatus,
    });
    const effect = response.meta?.approval_effect;
    return {
      settlement: mapSettlement(response.data),
      approvalEffect:
        effect === "flow_restarted" || effect === "reapproval_required" ? effect : "none",
      changes: response.meta?.changes ?? [],
    };
  },

  /**
   * Enviar borrador/devuelta a autorización.
   * Body opcional H-2: ack de viajes con `calculation_gap` post-mínimo (defaults false).
   */
  submitSettlement: async (
    id: string,
    ack?: {
      acknowledgeZeroKmTrips?: boolean;
      acknowledgeZeroFreightTrips?: boolean;
    },
  ): Promise<DriverSettlement> => {
    const body =
      ack &&
      (ack.acknowledgeZeroKmTrips !== undefined ||
        ack.acknowledgeZeroFreightTrips !== undefined)
        ? {
            acknowledgeZeroKmTrips: ack.acknowledgeZeroKmTrips ?? false,
            acknowledgeZeroFreightTrips: ack.acknowledgeZeroFreightTrips ?? false,
          }
        : undefined;
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${id}/submit`,
      body,
    );
    return mapSettlement(response.data);
  },

  approveSettlement: async (
    id: string,
    guards?: ApprovalGuards,
  ): Promise<ApproveSettlementResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiDriverSettlementRaw & { approval_outcome?: string | null }>
    >(`${BASE_ENDPOINT}/${id}/approve`, guards ? toGuardsBody(guards) : undefined);
    const outcome = response.data.approval_outcome;
    return {
      settlement: mapSettlement(response.data),
      outcome:
        outcome === "approved" || outcome === "step_signed" ? outcome : undefined,
    };
  },

  rejectSettlement: async (
    id: string,
    reason: string,
    guards?: ApprovalGuards,
  ): Promise<DriverSettlement> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${id}/reject`,
      { reason, ...toGuardsBody(guards) },
    );
    return mapSettlement(response.data);
  },

  returnSettlement: async (
    id: string,
    input: { reason: string; reasonCode: ApprovalReturnReasonCode; guards?: ApprovalGuards },
  ): Promise<DriverSettlement> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${id}/return`,
      { reason: input.reason, reason_code: input.reasonCode, ...toGuardsBody(input.guards) },
    );
    return mapSettlement(response.data);
  },

  cancelSettlement: async (
    id: string,
    input: { reason?: string; expectedStatus?: SettlementStatus } = {},
  ): Promise<DriverSettlement> => {
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${id}/cancel`,
      {
        ...(input.reason ? { reason: input.reason } : {}),
        ...(input.expectedStatus ? { expected_status: input.expectedStatus } : {}),
      },
    );
    return mapSettlement(response.data);
  },

  disburseSettlement: async (
    id: string,
    payload: DisburseSettlementFormData,
    expectedRevision: string,
  ): Promise<DriverSettlement> => {
    const cleanedPayload = {
      ...payload,
      notes: payload.notes?.trim() ? payload.notes.trim() : undefined,
      expected_revision: expectedRevision,
    };
    const response = await apiClient.post<ApiSingleResponse<ApiDriverSettlementRaw>>(
      `${BASE_ENDPOINT}/${id}/disburse`,
      cleanedPayload,
    );
    return mapSettlement(response.data);
  },

  /** POST /settlements/batch/approve — F7 TEC §C.7 */
  batchApproveSettlements: async (
    payload: BatchApproveSettlementsPayload,
  ): Promise<SettlementBatchActionResult> => {
    const body: Record<string, unknown> = {
      settlement_ids: [...payload.settlementIds],
    };
    if (payload.expectedStep !== undefined) body.expected_step = payload.expectedStep;
    if (payload.expectedRevision) body.expected_revision = payload.expectedRevision;

    const response = await apiClient.post<
      ApiSingleResponse<ApiSettlementBatchActionRaw> & { message?: string }
    >(`${BASE_ENDPOINT}/batch/approve`, body);
    return mapSettlementBatchActionResult(response.data, response.message);
  },

  /** POST /settlements/batch/reject — F7 TEC §C.7 */
  batchRejectSettlements: async (
    payload: BatchRejectSettlementsPayload,
  ): Promise<SettlementBatchActionResult> => {
    const body: Record<string, unknown> = {
      settlement_ids: [...payload.settlementIds],
      reason: payload.reason,
    };
    if (payload.expectedStep !== undefined) body.expected_step = payload.expectedStep;
    if (payload.expectedRevision) body.expected_revision = payload.expectedRevision;

    const response = await apiClient.post<
      ApiSingleResponse<ApiSettlementBatchActionRaw> & { message?: string }
    >(`${BASE_ENDPOINT}/batch/reject`, body);
    return mapSettlementBatchActionResult(response.data, response.message);
  },

  /**
   * POST /settlements/batch/disburse — F7 TEC §C.7.
   * Sin `disbursementMethod`: API deriva SPEI/cash por hasClabe (nunca envía CLABE).
   * `generateDispersionFile` se ignora hasta F8.
   */
  batchDisburseSettlements: async (
    payload: BatchDisburseSettlementsPayload,
  ): Promise<SettlementBatchActionResult> => {
    const body: Record<string, unknown> = {
      settlement_ids: [...payload.settlementIds],
      disbursed_at: payload.disbursedAt,
      expected_revisions: { ...payload.expectedRevisions },
    };
    if (payload.references) {
      body.references = { ...payload.references };
    } else {
      body.disbursement_reference = payload.disbursementReference;
    }
    const notes = payload.notes?.trim();
    if (notes) body.notes = notes;
    if (payload.disbursementMethod) {
      body.disbursement_method = payload.disbursementMethod;
    }
    if (payload.generateDispersionFile !== undefined) {
      body.generate_dispersion_file = payload.generateDispersionFile;
    }

    const response = await apiClient.post<
      ApiSingleResponse<ApiSettlementBatchActionRaw> & { message?: string }
    >(`${BASE_ENDPOINT}/batch/disburse`, body);
    return mapSettlementBatchActionResult(response.data, response.message);
  },

  // ==========================================================================
  // CORRIDA DEL DÍA DE PAGO (addendum ADR-0085 · F6)
  // ==========================================================================

  listPayRuns: async (): Promise<PayRunSummary[]> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPayRunSummaryRaw[]>>(
      `${BASE_ENDPOINT}/pay-runs`,
    );
    return (response.data ?? []).map(mapPayRunSummary);
  },

  /** Historial (addendum ADR-0085 F7, D7). */
  listPayRunHistory: async (limit = 20): Promise<PayRunHistoryRow[]> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPayRunHistoryRowRaw[]>>(
      `${BASE_ENDPOINT}/pay-runs/history`,
      { params: { limit: String(limit) } },
    );
    return (response.data ?? []).map(mapPayRunHistoryRow);
  },

  /**
   * GET /pay-runs/:salary_period/export?pay_date=&format=pdf|xlsx
   * El nombre del archivo lo pone el API (`filename*`); el local es respaldo.
   */
  exportPayRun: async (
    salaryPeriod: PayRunPeriod,
    payDate: string,
    format: PayRunExportFormat,
  ): Promise<void> => {
    await apiClient.downloadFile(
      `${BASE_ENDPOINT}/pay-runs/${salaryPeriod}/export`,
      `Corte ${PERIOD_FILE_LABEL[salaryPeriod]} ${payDate}.${format}`,
      { params: { pay_date: payDate, format }, timeout: DOCUMENT_TIMEOUT_MS },
    );
  },

  /**
   * GET /pay-runs/:salary_period/receipts?pay_date=
   * PDF con un recibo por operador, para cualquier forma de pago.
   */
  exportPayRunReceipts: async (
    salaryPeriod: PayRunPeriod,
    payDate: string,
  ): Promise<void> => {
    await apiClient.downloadFile(
      `${BASE_ENDPOINT}/pay-runs/${salaryPeriod}/receipts`,
      `Recibos ${PERIOD_FILE_LABEL[salaryPeriod]} ${payDate}.pdf`,
      { params: { pay_date: payDate }, timeout: DOCUMENT_TIMEOUT_MS },
    );
  },

  /**
   * GET /settlements/:id/receipt — PDF; solo pagos autorizados o ya registrados.
   * Un ajuste por pago de más da su acuerdo de descuento, no un recibo.
   */
  downloadReceipt: async (
    id: string,
    settlementNumber: string,
    documentName = "Recibo",
  ): Promise<void> => {
    await apiClient.downloadFile(
      `${BASE_ENDPOINT}/${id}/receipt`,
      `${documentName} ${settlementNumber}.pdf`,
      { timeout: DOCUMENT_TIMEOUT_MS },
    );
  },

  /** Día de pago por ritmo (P1): cuerpo completo. */
  updatePaySchedule: async (schedule: SettlementPaySchedule): Promise<void> => {
    await apiClient.put(`${BASE_ENDPOINT}/settings/pay-schedule`, {
      pay_weekday_weekly: schedule.payWeekdayWeekly,
      pay_offset_days_biweekly: schedule.payOffsetDaysBiweekly,
      pay_offset_days_monthly: schedule.payOffsetDaysMonthly,
      per_trip_pay_run: schedule.perTripPayRun,
      pay_runs_start_date: schedule.payRunsStartDate,
    });
  },

  getPayRun: async (salaryPeriod: PayRunPeriod, payDate?: string): Promise<PayRunDetail> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPayRunDetailRaw>>(
      `${BASE_ENDPOINT}/pay-runs/${salaryPeriod}`,
      { params: payDate ? { pay_date: payDate } : undefined },
    );
    return mapPayRunDetail(response.data);
  },

  /** Un operador con sus ajustes ya calculados. No escribe. */
  previewPayRunOperator: async (
    salaryPeriod: PayRunPeriod,
    employeeId: string,
    payDate: string,
    lineAdjustments: readonly PayRunLineAdjustment[],
  ): Promise<PayRunOperator> => {
    const response = await apiClient.post<ApiSingleResponse<ApiPayRunOperatorRaw>>(
      `${BASE_ENDPOINT}/pay-runs/${salaryPeriod}/operators/${employeeId}/preview`,
      {
        pay_date: payDate,
        line_adjustments: lineAdjustments.map(toLineAdjustmentBody),
      },
    );
    return mapPayRunOperator(response.data);
  },

  /** Crea las liquidaciones de la corrida (Idempotency-Key UUID obligatorio). */
  createFromPayRun: async (
    salaryPeriod: PayRunPeriod,
    payload: PayRunWritePayload,
    idempotencyKey: string,
  ): Promise<PayRunWriteResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPayRunWriteRaw> & { message?: string }
    >(
      `${BASE_ENDPOINT}/pay-runs/${salaryPeriod}/create`,
      {
        payDate: payload.payDate,
        employeeIds: payload.employeeIds,
        submitForApproval: payload.submitForApproval ?? true,
        acknowledgements: payload.acknowledgements ?? [],
        ...(payload.advancesToApply !== undefined
          ? {
              advances_to_apply: payload.advancesToApply.map((advance) => ({
                employee_id: advance.employeeId,
                advance_id: advance.advanceId,
                amount_to_deduct: advance.amountToDeduct,
              })),
            }
          : {}),
        ...(payload.lineAdjustments !== undefined
          ? { line_adjustments: payload.lineAdjustments.map(toLineAdjustmentBody) }
          : {}),
        ...(payload.reviewedPayments !== undefined
          ? {
              reviewed_payments: payload.reviewedPayments.map((payment) => ({
                employee_id: payment.employeeId,
                period_start: payment.periodStart,
                period_end: payment.periodEnd,
              })),
            }
          : {}),
      },
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return mapPayRunWriteResult(response.data, response.message);
  },

  /** Crear → enviar → autorizar en un paso; el API evalúa R5 (403 si no aplica). */
  reviewAndPayPayRun: async (
    salaryPeriod: PayRunPeriod,
    payload: PayRunWritePayload,
    idempotencyKey: string,
  ): Promise<PayRunWriteResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPayRunWriteRaw> & { message?: string }
    >(
      `${BASE_ENDPOINT}/pay-runs/${salaryPeriod}/review-and-pay`,
      {
        payDate: payload.payDate,
        employeeIds: payload.employeeIds,
        acknowledgements: payload.acknowledgements ?? [],
        ...(payload.advancesToApply !== undefined
          ? {
              advances_to_apply: payload.advancesToApply.map((advance) => ({
                employee_id: advance.employeeId,
                advance_id: advance.advanceId,
                amount_to_deduct: advance.amountToDeduct,
              })),
            }
          : {}),
        ...(payload.lineAdjustments !== undefined
          ? { line_adjustments: payload.lineAdjustments.map(toLineAdjustmentBody) }
          : {}),
        ...(payload.reviewedPayments !== undefined
          ? {
              reviewed_payments: payload.reviewedPayments.map((payment) => ({
                employee_id: payment.employeeId,
                period_start: payment.periodStart,
                period_end: payment.periodEnd,
              })),
            }
          : {}),
      },
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return mapPayRunWriteResult(response.data, response.message);
  },

  // ==========================================================================
  // QA-43 · PAGADO FUERA DE TLAMX
  // ==========================================================================
  listExternalTripPayments: async (
    params: ListExternalTripPaymentsParams = {},
  ): Promise<MappedPaginatedResult<ExternalTripPayment>> => {
    const queryParams: Record<string, string> = {
      status: "live",
      page: String(params.page ?? 1),
      page_size: String(params.pageSize ?? 25),
    };
    if (params.search) queryParams.search = params.search;
    if (params.paidFrom) queryParams.paid_from = params.paidFrom;
    if (params.paidTo) queryParams.paid_to = params.paidTo;

    const response = await apiClient.get<ApiPageRaw<ApiExternalTripPaymentRaw>>(
      `${BASE_ENDPOINT}/external-trip-payments`,
      { params: queryParams },
    );
    const { total, page, pageSize, totalPages } = response.pagination;
    return {
      data: response.data.map(mapExternalTripPayment),
      pagination: { total, page, limit: pageSize, totalPages },
    };
  },

  /** Todos los viajes que se pueden marcar: una página a medias escondería viajes sin avisar. */
  listExternalTripCandidates: async (employeeId: string): Promise<ExternalTripCandidate[]> => {
    const candidates: ExternalTripCandidate[] = [];
    for (let page = 1; ; page += 1) {
      const response = await apiClient.get<ApiPageRaw<ApiExternalTripCandidateRaw>>(
        `${BASE_ENDPOINT}/external-trip-payments/candidates`,
        {
          params: {
            employee_id: employeeId,
            page: String(page),
            page_size: String(CANDIDATES_PAGE_SIZE),
          },
        },
      );
      candidates.push(...response.data.map(mapExternalTripCandidate));
      if (page >= response.pagination.totalPages) return candidates;
    }
  },

  markTripsPaidOutside: async (input: MarkTripsPaidOutsideInput): Promise<void> => {
    await apiClient.post(`${BASE_ENDPOINT}/external-trip-payments`, input);
  },

  voidExternalTripPayment: async (id: string): Promise<void> => {
    await apiClient.post(`${BASE_ENDPOINT}/external-trip-payments/${id}/void`, {});
  },

  voidExternalPeriodDeclaration: async (id: string): Promise<VoidedPeriodDeclaration> => {
    const response = await apiClient.post<ApiSingleResponse<ApiVoidedPeriodDeclarationRaw>>(
      `${BASE_ENDPOINT}/external-period-declarations/${id}/void`,
      {},
    );
    return mapVoidedPeriodDeclaration(response.data);
  },
};

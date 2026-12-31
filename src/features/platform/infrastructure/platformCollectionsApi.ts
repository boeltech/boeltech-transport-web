import { apiClient, type ApiSingleResponse, type MappedPaginatedResult } from "@shared/api";
import {
  mapSaasCfdiArAddon,
  type ApiSaasCfdiArAddon,
} from "@shared/saas-cfdi";
import {
  PLATFORM_ACCOUNT_PAYMENT_METHODS,
  type AccountPaymentPreview,
  type AccountPaymentPreviewParams,
  type PlatformAccountPaymentMethod,
  type PlatformArAging,
  type PlatformArCloseSummary,
  type PlatformArCounts,
  type PlatformArLastAttempt,
  type PlatformArNextAction,
  type PlatformCollectionRow,
  type PlatformCollectionsListParams,
  type PlatformFailureLabelKey,
  type RecordAccountPaymentPayload,
  type RecordAccountPaymentResult,
  type ReleaseCardPausePayload,
  type SendSaasChargeNoticeResult,
} from "../domain/collections";
import { mapPlatformSaasArRow, type ApiPlatformSaasArRow } from "./mappers";
import type { ChargeCardPause } from "../domain/externalComplements";
import {
  mapChargeCardPause,
  mapExternalComplementPreviews,
  mapRegisteredExternalComplements,
} from "./platformExternalComplementRead";
import {
  mapPlatformCollectionExtras,
  mapPlatformCollectionReversals,
  mapSendSaasChargeNoticeResult,
  type ApiPlatformCollectionExtras,
  type ApiPlatformCollectionReversal,
  type ApiSendSaasChargeNotice,
} from "./platformCollectionRead";

/** Fila de /billing/ar con los aditivos de F2 (handoff-tec §C.5). Todos opcionales para tolerar la API anterior. */
export interface ApiPlatformCollectionRow extends ApiPlatformSaasArRow {
  folio?: string | null;
  account?: { id: string; name: string } | null;
  product_code?: string;
  concept?: { period_key: string; plan_code: string; motrices: number | null; addons: string[] };
  collection?: {
    mode: "auto_stripe" | "manual";
    has_payment_method: boolean;
    /** F-13 (F3). */
    manual_method?: string | null;
    last_attempt: {
      outcome: PlatformArLastAttempt["outcome"];
      failure_code: string | null;
      failure_label_key: PlatformFailureLabelKey | null;
      at: string;
    } | null;
  } & ApiPlatformCollectionExtras;
  next_action?: PlatformArNextAction | null;
  /** F4 · SDD §7.1. */
  cfdi?: ApiSaasCfdiArAddon | null;
  reversals?: ApiPlatformCollectionReversal[];
}

export interface ApiPlatformArCloseSummary {
  period_key: string;
  issuance: {
    ran: boolean;
    issued: number;
    /** Fecha de la corrida: no se muestra (HS-20). */
    issued_at: string | null;
    first_issued_at?: string | null;
    last_issued_at?: string | null;
    exceptions: Array<{
      account: { id: string; name: string };
      tenant_id: string;
      product_code: string;
      reason: string;
      /** F-14 (F3). */
      subscription_status?: string | null;
    }>;
  };
  auto_charge: {
    charged: number;
    charged_cents: number;
    failed: number;
    requires_action: number;
    processing: number;
    card_paused?: { count: number; invoice: { id: string; tenant_id: string } | null };
  };
  manual: { open: number; open_cents: number; accounts: Array<{ id: string; name: string }> };
  carry_over_overdue: { invoices: number; cents: number; accounts: number };
  invoicing?: {
    cash: number;
    credit: number;
    attention: number;
    rep_pending: number;
    rep_deadline: string | null;
    external_complements?: { pending: number; deadline: string | null; external_complement_id: string | null };
  };
}

export interface ApiPlatformArAging {
  total_open_cents: number;
  buckets: PlatformArAging["buckets"];
}

export interface ApiPlatformArCounts {
  to_collect: number;
  overdue: number;
  exceptions: number;
  exceptions_detail?: { auto_charge: number; issuance: number; issuance_period_key: string | null };
  paid: number;
  all: number;
  cfdi_attention?: number;
}

export interface ApiAccountPaymentPreview {
  complements: Array<{ receiver_rfc: string; invoice_ids: string[]; amount_cents: number }>;
  external_complements?: unknown;
  pue: Array<{
    invoice_id: string;
    amount_cents: number;
    already_stamped: boolean;
    deadline?: string | null;
    days_left?: number | null;
  }>;
  needs_external_confirmation: Array<{
    invoice_id: string;
    folio: string | null;
    amount_cents: number;
    reason?: string;
  }>;
  warnings: string[];
  blocked: { code: string; message: string; details?: Record<string, unknown> | null } | null;
}

export function mapAccountPaymentPreview(raw: ApiAccountPaymentPreview): AccountPaymentPreview {
  return {
    complements: raw.complements.map((c) => ({
      receiverRfc: c.receiver_rfc,
      invoiceIds: c.invoice_ids,
      amountCents: c.amount_cents,
    })),
    externalComplements: mapExternalComplementPreviews(raw.external_complements),
    pue: raw.pue.map((p) => ({
      invoiceId: p.invoice_id,
      amountCents: p.amount_cents,
      alreadyStamped: p.already_stamped,
      deadline: p.deadline ?? null,
      daysLeft: p.days_left ?? null,
    })),
    needsExternalConfirmation: raw.needs_external_confirmation.map((c) => ({
      invoiceId: c.invoice_id,
      folio: c.folio,
      amountCents: c.amount_cents,
      closedWithoutMethod: c.reason === "external_without_method",
    })),
    warnings: raw.warnings,
    blocked: raw.blocked ? { code: raw.blocked.code, message: raw.blocked.message } : null,
  };
}

export function mapPlatformCollectionRow(raw: ApiPlatformCollectionRow): PlatformCollectionRow {
  const base = mapPlatformSaasArRow(raw);
  const c = raw.collection;
  return {
    ...base,
    folio: raw.folio ?? null,
    account: raw.account ?? null,
    productCode: raw.product_code ?? "tlamx",
    concept: {
      periodKey: raw.concept?.period_key ?? raw.period_key,
      planCode: raw.concept?.plan_code ?? raw.plan_code,
      motrices: raw.concept?.motrices ?? null,
      addons: raw.concept?.addons ?? [],
    },
    collection: {
      mode: c?.mode ?? "manual",
      hasPaymentMethod: c?.has_payment_method ?? false,
      manualMethod: (PLATFORM_ACCOUNT_PAYMENT_METHODS as readonly string[]).includes(c?.manual_method ?? "")
        ? (c!.manual_method as PlatformAccountPaymentMethod)
        : null,
      lastAttempt: c?.last_attempt
        ? {
            outcome: c.last_attempt.outcome,
            failureCode: c.last_attempt.failure_code,
            failureLabelKey: c.last_attempt.failure_label_key,
            at: c.last_attempt.at,
          }
        : null,
      ...mapPlatformCollectionExtras(c),
    },
    nextAction: raw.next_action ?? null,
    cfdi: mapSaasCfdiArAddon(raw.cfdi),
    reversals: mapPlatformCollectionReversals(raw.reversals),
  };
}

export function mapPlatformArCloseSummary(raw: ApiPlatformArCloseSummary): PlatformArCloseSummary {
  const inv = raw.invoicing;
  return {
    periodKey: raw.period_key,
    issuance: {
      ran: raw.issuance.ran,
      issued: raw.issuance.issued,
      firstIssuedAt: raw.issuance.first_issued_at ?? null,
      lastIssuedAt: raw.issuance.last_issued_at ?? null,
      exceptions: raw.issuance.exceptions.map((e) => ({
        account: e.account,
        tenantId: e.tenant_id,
        productCode: e.product_code,
        reason: e.reason,
        subscriptionStatus: e.subscription_status ?? null,
      })),
    },
    autoCharge: {
      charged: raw.auto_charge.charged,
      chargedCents: raw.auto_charge.charged_cents,
      failed: raw.auto_charge.failed,
      requiresAction: raw.auto_charge.requires_action,
      processing: raw.auto_charge.processing,
      cardPaused: {
        count: raw.auto_charge.card_paused?.count ?? 0,
        invoice: raw.auto_charge.card_paused?.invoice
          ? {
              id: raw.auto_charge.card_paused.invoice.id,
              tenantId: raw.auto_charge.card_paused.invoice.tenant_id,
            }
          : null,
      },
    },
    manual: {
      open: raw.manual.open,
      openCents: raw.manual.open_cents,
      accounts: raw.manual.accounts,
    },
    carryOverOverdue: { ...raw.carry_over_overdue },
    invoicing: {
      cash: inv?.cash ?? 0,
      credit: inv?.credit ?? 0,
      attention: inv?.attention ?? 0,
      repPending: inv?.rep_pending ?? 0,
      repDeadline: inv?.rep_deadline ?? null,
      byHand: {
        pending: inv?.external_complements?.pending ?? 0,
        deadline: inv?.external_complements?.deadline ?? null,
        id: inv?.external_complements?.external_complement_id ?? null,
      },
    },
  };
}

export function mapPlatformArCounts(raw: ApiPlatformArCounts): PlatformArCounts {
  return {
    toCollect: raw.to_collect,
    overdue: raw.overdue,
    exceptions: raw.exceptions,
    exceptionsDetail: {
      autoCharge: raw.exceptions_detail?.auto_charge ?? raw.exceptions,
      issuance: raw.exceptions_detail?.issuance ?? 0,
      issuancePeriodKey: raw.exceptions_detail?.issuance_period_key ?? null,
    },
    paid: raw.paid,
    all: raw.all,
    cfdiAttention: raw.cfdi_attention ?? 0,
  };
}

const BASE = "/platform/billing/ar";

/** Cobranza (pedido consola-hoy-y-cobranza F2). */
export const platformCollectionsApi = {
  list: async (
    params: PlatformCollectionsListParams,
  ): Promise<MappedPaginatedResult<PlatformCollectionRow>> => {
    const query: Record<string, unknown> = {
      view: params.view,
      page: params.page ?? 1,
      page_size: params.pageSize ?? 25,
    };
    if (params.periodKey) query.period_key = params.periodKey;
    if (params.tenantId) query.tenant_id = params.tenantId;
    if (params.accountId) query.account_id = params.accountId;
    if (params.q) query.q = params.q;
    if (params.product) query.product = params.product;
    const response = await apiClient.get<{
      data: ApiPlatformCollectionRow[];
      pagination: { page: number; page_size: number; total: number };
    }>(BASE, { params: query, authScope: "platform" });
    const pageSize = response.pagination.page_size;
    const total = response.pagination.total;
    return {
      data: response.data.map(mapPlatformCollectionRow),
      pagination: {
        page: response.pagination.page,
        limit: pageSize,
        total,
        totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
      },
    };
  },

  getCloseSummary: async (periodKey: string | null, product: string | null): Promise<PlatformArCloseSummary> => {
    const params: Record<string, string> = {};
    if (periodKey) params.period_key = periodKey;
    if (product) params.product = product;
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformArCloseSummary>>(`${BASE}/close-summary`, {
      params,
      authScope: "platform",
    });
    return mapPlatformArCloseSummary(response.data);
  },

  getAging: async (product: string | null, tenantId: string | null): Promise<PlatformArAging> => {
    const params: Record<string, string> = {};
    if (product) params.product = product;
    if (tenantId) params.tenant_id = tenantId;
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformArAging>>(`${BASE}/aging`, {
      params,
      authScope: "platform",
    });
    return { totalOpenCents: response.data.total_open_cents, buckets: response.data.buckets };
  },

  getCounts: async (filters: {
    periodKey?: string;
    tenantId?: string;
    product: string | null;
  }): Promise<PlatformArCounts> => {
    const params: Record<string, string> = {};
    if (filters.periodKey) params.period_key = filters.periodKey;
    if (filters.tenantId) params.tenant_id = filters.tenantId;
    if (filters.product) params.product = filters.product;
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformArCounts>>(`${BASE}/counts`, {
      params,
      authScope: "platform",
    });
    return mapPlatformArCounts(response.data);
  },

  /** POST /platform/accounts/:accountId/payments/preview: qué saldría al registrar. No guarda nada. */
  previewAccountPayment: async (
    accountId: string,
    params: AccountPaymentPreviewParams,
  ): Promise<AccountPaymentPreview> => {
    const response = await apiClient.post<ApiSingleResponse<ApiAccountPaymentPreview>>(
      `/platform/accounts/${encodeURIComponent(accountId)}/payments/preview`,
      {
        invoice_ids: params.invoiceIds,
        paid_at: params.paidAt,
        method: params.method,
        sat_payment_form: params.satPaymentForm,
      },
      { authScope: "platform" },
    );
    return mapAccountPaymentPreview(response.data);
  },

  /** F3 · POST /platform/accounts/:accountId/payments (handoff-tec §C.6): un pago, varios cobros. */
  recordAccountPayment: async (
    accountId: string,
    payload: RecordAccountPaymentPayload,
  ): Promise<RecordAccountPaymentResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<{
        payment_group_id: string;
        invoices: Array<{ id: string }>;
        reactivated_tenant_ids: string[];
        replayed: boolean;
        external_complements?: unknown;
      }>
    >(
      `/platform/accounts/${encodeURIComponent(accountId)}/payments`,
      {
        invoice_ids: payload.invoiceIds,
        amount_cents: payload.amountCents,
        paid_at: payload.paidAt,
        method: payload.method,
        reference: payload.reference,
        notes: payload.notes,
        reactivate_access: payload.reactivateAccess,
        idempotency_key: payload.idempotencyKey,
        ...(payload.satPaymentForm ? { sat_payment_form: payload.satPaymentForm } : {}),
        ...(payload.noExternalCreditInvoiceIds?.length
          ? { no_external_credit_invoice_ids: payload.noExternalCreditInvoiceIds }
          : {}),
        ...(payload.externalComplements?.length
          ? {
              external_complements: payload.externalComplements.map((c) => ({
                receiver_rfc: c.receiverRfc,
                responsible_name: c.responsibleName,
              })),
            }
          : {}),
        ...(payload.joinExternalComplement
          ? {
              join_external_complement: {
                id: payload.joinExternalComplement.id,
                expected_version: payload.joinExternalComplement.expectedVersion,
              },
            }
          : {}),
        ...(payload.otherDepositReason ? { duplicate_reference_reason: payload.otherDepositReason } : {}),
      },
      { authScope: "platform" },
    );
    return {
      paymentGroupId: response.data.payment_group_id,
      invoiceIds: response.data.invoices.map((i) => i.id),
      reactivatedTenantIds: response.data.reactivated_tenant_ids,
      replayed: response.data.replayed,
      externalComplements: mapRegisteredExternalComplements(response.data.external_complements),
    };
  },

  /** POST …/card-pause/release (owner): la tarjeta puede volver a cobrar ese cobro. */
  releaseCardPause: async ({
    tenantId,
    invoiceId,
    reason,
  }: ReleaseCardPausePayload): Promise<ChargeCardPause | null> => {
    const response = await apiClient.post<ApiSingleResponse<{ card_pause?: unknown }>>(
      `/platform/tenants/${encodeURIComponent(tenantId)}/saas-invoices/${encodeURIComponent(invoiceId)}/card-pause/release`,
      { reason, confirmed: true },
      { authScope: "platform" },
    );
    return mapChargeCardPause(response.data?.card_pause);
  },

  /** F8 · POST /platform/tenants/:id/saas-invoices/:invoiceId/charge-notice (owner). */
  sendChargeNotice: async (
    tenantId: string,
    invoiceId: string,
  ): Promise<SendSaasChargeNoticeResult> => {
    const response = await apiClient.post<ApiSingleResponse<ApiSendSaasChargeNotice>>(
      `/platform/tenants/${encodeURIComponent(tenantId)}/saas-invoices/${encodeURIComponent(invoiceId)}/charge-notice`,
      {},
      { authScope: "platform" },
    );
    return mapSendSaasChargeNoticeResult(response.data);
  },
};

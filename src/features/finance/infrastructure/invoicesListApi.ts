/**
 * Listado de facturas del hub Finanzas via GET /invoices.
 *
 * El tab mapea solo los campos que necesita la tabla/KPI. El DTO API completo
 * (tenant_id, subtotales, etc.) lo comparte también invoicingApi.getAll —
 * recorte de superficie en el endpoint queda post-v1 (auditoría H11).
 */

import { apiClient } from "@shared/api";
import type { ApiPagination } from "@shared/api";
import type {
  FinanceAttentionReason,
  FinanceInvoiceBucketCounts,
  FinanceInvoiceListFilters,
  FinanceInvoiceListItem,
  FinanceInvoiceStatus,
  FinanceLastStampError,
  FinancePortalBucketCounts,
  FinancePortalPaymentStatus,
  FinancePortalSummary,
  FinancePueCollectionPhase,
  PaginatedFinanceInvoices,
} from "@features/finance/domain";
// Domain only: the feature barrel loads auth storage and cycles into finance hooks.
// eslint-disable-next-line no-restricted-imports -- barrel init breaks node tests
import { parseInvoiceBillingScope } from "@features/invoicing/domain";

const INVOICES = "/invoices";

function mapAutoDispatch(
  raw: unknown,
): FinanceInvoiceListItem["autoDispatch"] {
  if (raw == null || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const lastItemStatus = item.last_item_status ?? item.lastItemStatus;
  return {
    lastItemStatus:
      lastItemStatus == null || lastItemStatus === ""
        ? null
        : String(lastItemStatus),
  };
}

function mapPueCollection(raw: unknown): FinancePueCollectionPhase | null {
  if (raw == null || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const phase = String(item.phase ?? "");
  if (phase === "ok") return { phase };
  const deadline = String(item.deadline ?? "");
  const deadlineFromOriginal = item.deadline_from_original === true;
  if (phase === "in_term") {
    return deadline ? { phase, deadline, deadlineFromOriginal } : { phase };
  }
  if (phase === "approaching") {
    const daysRemaining = Number(
      item.days_remaining ?? item.daysRemaining ?? 0,
    );
    if (!deadline) return null;
    return {
      phase: "approaching",
      deadline,
      deadlineFromOriginal,
      daysRemaining: Number.isFinite(daysRemaining) ? daysRemaining : 0,
    };
  }
  if (phase === "overdue_unpaid") {
    if (!deadline) return null;
    return { phase: "overdue_unpaid", deadline, deadlineFromOriginal };
  }
  return null;
}

function mapLastStampError(raw: unknown): FinanceLastStampError | null {
  if (raw == null || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const message = item.message == null ? null : String(item.message);
  const code = item.code == null ? null : String(item.code);
  const pacCode =
    item.pac_code == null && item.pacCode == null
      ? null
      : String(item.pac_code ?? item.pacCode);
  const hint = item.hint == null ? null : String(item.hint);
  const at =
    item.at == null && item.error_at == null
      ? null
      : String(item.at ?? item.error_at);
  if (!message && !code && !pacCode && !hint && !at) return null;
  return { code, message, pacCode, hint, at };
}

function mapPortalPaymentStatus(
  raw: unknown,
): FinancePortalPaymentStatus | null {
  if (raw == null || raw === "") return null;
  const value = String(raw);
  if (
    value === "por_pagar" ||
    value === "vencida" ||
    value === "pagada" ||
    value === "cancelada"
  ) {
    return value;
  }
  return null;
}

function mapAttentionReason(raw: unknown): FinanceAttentionReason | null {
  if (raw == null || raw === "") return null;
  const value = String(raw);
  if (
    value === "stamp_failed" ||
    value === "stamp_no_response" ||
    value === "substitution_cancel_pending" ||
    value === "pue_sin_cobro" ||
    value === "fiscal_attention"
  ) {
    return value;
  }
  return null;
}

function mapBucketCounts(raw: unknown): FinanceInvoiceBucketCounts | undefined {
  if (raw == null || typeof raw !== "object") return undefined;
  const item = raw as Record<string, unknown>;
  return {
    requiresAttention: Number(item.requires_attention ?? 0),
    drafts: Number(item.drafts ?? 0),
    unsent: Number(item.unsent ?? 0),
    vigentes: Number(item.vigentes ?? 0),
    cancellationPending: Number(item.cancellation_pending ?? 0),
    cancelled: Number(item.cancelled ?? 0),
  };
}

/**
 * Cierre V5 A2 — `meta.portal_bucket_counts: { por_pagar, pagada, cancelada }`.
 * PUNTO DE MAPEO del contrato: si el API usa otras claves, ajustar aquí.
 * Ausente → `undefined` y la página cae al cálculo local (comportamiento previo).
 */
export function mapPortalBucketCounts(
  raw: unknown,
): FinancePortalBucketCounts | undefined {
  if (raw == null || typeof raw !== "object") return undefined;
  const item = raw as Record<string, unknown>;
  const count = (value: unknown) => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) ? n : 0;
  };
  return {
    porPagar: count(item.por_pagar),
    pagada: count(item.pagada ?? item.pagadas),
    cancelada: count(item.cancelada ?? item.canceladas),
  };
}

function mapPortalSummary(raw: unknown): FinancePortalSummary | undefined {
  if (raw == null || typeof raw !== "object") return undefined;
  const item = raw as Record<string, unknown>;
  const porPagarRaw = (item.por_pagar ?? {}) as Record<string, unknown>;
  const vencidoRaw = (item.vencido ?? {}) as Record<string, unknown>;
  const nextRaw = item.proximo_vencimiento;
  let proximoVencimiento: FinancePortalSummary["proximoVencimiento"] = null;
  if (nextRaw != null && typeof nextRaw === "object") {
    const next = nextRaw as Record<string, unknown>;
    proximoVencimiento = {
      date: String(next.date ?? ""),
      invoiceId: String(next.invoice_id ?? ""),
      serie: String(next.serie ?? ""),
      folio: Number(next.folio ?? 0),
      balance: Number(next.balance ?? 0),
    };
  }
  return {
    porPagar: {
      amount: Number(porPagarRaw.amount ?? 0),
      count: Number(porPagarRaw.count ?? 0),
    },
    vencido: {
      amount: Number(vencidoRaw.amount ?? 0),
      count: Number(vencidoRaw.count ?? 0),
    },
    proximoVencimiento,
  };
}

function mapInvoiceListItem(raw: Record<string, unknown>): FinanceInvoiceListItem {
  const total = Number(raw.total ?? 0);
  const balanceDue = Number(raw.balance_due ?? 0);
  const totalPaidRaw = raw.total_paid;
  const totalPaid =
    totalPaidRaw == null
      ? Math.max(0, Number((total - balanceDue).toFixed(2)))
      : Number(totalPaidRaw);
  const dueDateRaw = raw.due_date;
  const dueDate =
    dueDateRaw == null || dueDateRaw === ""
      ? null
      : String(dueDateRaw);

  return {
    id: String(raw.id ?? ""),
    serie: String(raw.serie ?? ""),
    folio: Number(raw.folio ?? 0),
    receiverRfc: String(raw.receiver_rfc ?? ""),
    receiverName: String(raw.receiver_name ?? ""),
    clientId:
      raw.client_id == null || raw.client_id === ""
        ? null
        : String(raw.client_id),
    issuedAt: String(raw.issued_at ?? ""),
    dueDate,
    paymentMethod: String(raw.payment_method ?? ""),
    paymentForm: raw.payment_form == null ? null : String(raw.payment_form),
    total,
    balanceDue,
    totalPaid: Number.isFinite(totalPaid) ? totalPaid : 0,
    tripCodes: Array.isArray(raw.trip_codes)
      ? raw.trip_codes.map((code) => String(code))
      : [],
    status: String(raw.status ?? "draft") as FinanceInvoiceStatus,
    dispatchSentAt:
      raw.dispatch_sent_at == null || raw.dispatch_sent_at === ""
        ? null
        : String(raw.dispatch_sent_at),
    autoDispatch: mapAutoDispatch(raw.auto_dispatch),
    billingScope: raw.billing_scope
      ? parseInvoiceBillingScope(String(raw.billing_scope))
      : undefined,
    sharePercent:
      raw.share_percent == null ? null : Number(raw.share_percent),
    pueCollection: mapPueCollection(raw.pue_collection),
    lastStampError: mapLastStampError(raw.last_stamp_error),
    portalPaymentStatus: mapPortalPaymentStatus(raw.portal_payment_status),
    attentionReason: mapAttentionReason(raw.attention_reason),
    satCancellationStatus:
      raw.sat_cancellation_status == null || raw.sat_cancellation_status === ""
        ? null
        : String(raw.sat_cancellation_status),
  };
}

export const financeInvoicesListApi = {
  getAll: async (
    filters?: FinanceInvoiceListFilters,
  ): Promise<PaginatedFinanceInvoices> => {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.limit) params.append("limit", String(filters.limit));
    if (filters?.emailDispatch)
      params.append("email_dispatch", filters.emailDispatch);
    if (filters?.cobro) params.append("cobro", filters.cobro);
    if (filters?.excludeDrafts === true) {
      params.append("exclude_drafts", "true");
    }
    if (filters?.attention === true) {
      params.append("attention", "true");
    }
    if (filters?.includeBucketCounts === true) {
      params.append("include_bucket_counts", "true");
    }
    if (filters?.billingScope) {
      params.append("billing_scope", filters.billingScope);
    }
    if (filters?.dateFrom) params.append("date_from", filters.dateFrom);
    if (filters?.dateTo) params.append("date_to", filters.dateTo);
    if (filters?.paymentMethod) {
      params.append("payment_method", filters.paymentMethod);
    }
    if (filters?.portalPaymentStatus) {
      params.append("portal_payment_status", filters.portalPaymentStatus);
    }

    const qs = params.toString();
    const response = await apiClient.get<{
      data: unknown[];
      pagination: ApiPagination;
      meta?: Record<string, unknown>;
    }>(`${INVOICES}${qs ? `?${qs}` : ""}`);

    const bucketCounts = mapBucketCounts(response.meta?.bucket_counts);
    const portalSummary = mapPortalSummary(response.meta?.portal_summary);
    const portalBucketCounts = mapPortalBucketCounts(
      response.meta?.portal_bucket_counts,
    );

    return {
      data: (response.data as unknown[]).map((item) =>
        mapInvoiceListItem(item as Record<string, unknown>),
      ),
      pagination: {
        page: response.pagination.page,
        limit: response.pagination.limit,
        total: response.pagination.total,
        totalPages: response.pagination.total_pages,
      },
      meta:
        bucketCounts || portalSummary || portalBucketCounts
          ? {
              ...(bucketCounts ? { bucketCounts } : {}),
              ...(portalSummary ? { portalSummary } : {}),
              ...(portalBucketCounts ? { portalBucketCounts } : {}),
            }
          : undefined,
    };
  },
};

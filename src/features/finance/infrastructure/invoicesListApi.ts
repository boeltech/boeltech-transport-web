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
  FinanceInvoiceListFilters,
  FinanceInvoiceListItem,
  FinanceInvoiceStatus,
  FinanceLastStampError,
  FinancePortalPaymentStatus,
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
  if (phase === "ok" || phase === "in_term") {
    return { phase };
  }
  if (phase === "approaching") {
    const deadline = String(item.deadline ?? "");
    const daysRemaining = Number(
      item.days_remaining ?? item.daysRemaining ?? 0,
    );
    if (!deadline) return null;
    return {
      phase: "approaching",
      deadline,
      daysRemaining: Number.isFinite(daysRemaining) ? daysRemaining : 0,
    };
  }
  if (phase === "overdue_unpaid") {
    const deadline = String(item.deadline ?? "");
    if (!deadline) return null;
    return { phase: "overdue_unpaid", deadline };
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

function mapInvoiceListItem(raw: Record<string, unknown>): FinanceInvoiceListItem {
  const total = Number(raw.total ?? 0);
  const balanceDue = Number(raw.balance_due ?? 0);
  const totalPaidRaw = raw.total_paid;
  const totalPaid =
    totalPaidRaw == null
      ? Math.max(0, Number((total - balanceDue).toFixed(2)))
      : Number(totalPaidRaw);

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
    paymentMethod: String(raw.payment_method ?? ""),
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

    const qs = params.toString();
    const response = await apiClient.get<{
      data: unknown[];
      pagination: ApiPagination;
    }>(`${INVOICES}${qs ? `?${qs}` : ""}`);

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
    };
  },
};

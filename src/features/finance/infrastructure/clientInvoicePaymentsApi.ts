/**
 * F0/F7 D.9 — Tab Pagos portal: GET /clients/:clientId/invoice-payments
 */

import { apiClient } from "@shared/api";
import type { ApiPagination } from "@shared/api";
import type {
  ClientInvoicePaymentListItem,
  PaginatedClientInvoicePayments,
} from "@features/finance/domain";

function mapRow(raw: Record<string, unknown>): ClientInvoicePaymentListItem {
  return {
    id: String(raw.id ?? ""),
    invoiceId: String(raw.invoice_id ?? ""),
    invoiceFolioLabel: String(raw.invoice_folio_label ?? ""),
    amount: Number(raw.amount ?? 0),
    currency: String(raw.currency ?? "MXN"),
    paymentDate: String(raw.payment_date ?? "").slice(0, 10),
    paymentForm: String(raw.payment_form ?? ""),
    reference: raw.reference == null ? null : String(raw.reference),
    repStatus: raw.rep_status == null ? null : String(raw.rep_status),
    repCfdiUuid: raw.rep_cfdi_uuid == null ? null : String(raw.rep_cfdi_uuid),
    createdAt: String(raw.created_at ?? ""),
  };
}

export const clientInvoicePaymentsApi = {
  list: async (
    clientId: string,
    params?: { page?: number; limit?: number },
  ): Promise<PaginatedClientInvoicePayments> => {
    const search = new URLSearchParams();
    if (params?.page) search.append("page", String(params.page));
    if (params?.limit) search.append("limit", String(params.limit));
    const qs = search.toString();
    const response = await apiClient.get<{
      data: unknown[];
      pagination: ApiPagination;
    }>(`/clients/${clientId}/invoice-payments${qs ? `?${qs}` : ""}`);

    return {
      data: (response.data as unknown[]).map((item) =>
        mapRow(item as Record<string, unknown>),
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

/**
 * Invoicing API Client
 * Clean Architecture - Infrastructure Layer
 *
 * Comunicación HTTP con el backend de facturación.
 * Retorna siempre entidades del dominio.
 */

import { apiClient, resolveDownloadFileName } from "@shared/api";
import type { ApiPagination } from "@shared/api";
import type {
  Invoice,
  Payment,
  InvoicePrefill,
  PaginatedInvoices,
  PaginatedDispatchDocuments,
  CreateInvoicePayload,
  UpdateInvoicePayload,
  UpdateInternalNotesPayload,
  CancelInvoicePayload,
  CreatePaymentPayload,
  SubstituteStampedInvoicePayload,
  SubstituteStampedInvoiceResult,
  InvoiceFilters,
  InvoiceBillingScope,
  InvoiceSendRecipients,
  DispatchDocumentsFilters,
  SendInvoicePayload,
  SendInvoiceBatchPayload,
  SendInvoiceBatchResult,
  SendBatchPollResult,
  StampingReadiness,
  CartaPorteReadiness,
  CartaPorteReadinessQuery,
  ConsultPacResult,
  SatStatusResult,
  CancellationReceipt,
} from "@features/invoicing/domain";
import {
  mapInvoice,
  mapInvoiceListItem,
  mapPayment,
  mapInvoicePrefill,
  mapInvoiceSendRecipients,
  mapDispatchDocumentItem,
  mapSendInvoiceBatchResult,
  mapSendBatchPollResult,
  mapCartaPorteReadiness,
  mapStampingReadiness,
  mapConsultPacResult,
  mapSatStatusResult,
  mapCancellationReceipt,
  toApiCreateInvoice,
  toApiUpdateInvoice,
  toApiUpdateInternalNotes,
  toApiCancelInvoice,
  toApiCreatePayment,
  toApiSubstituteStampedInvoice,
  toApiSendInvoice,
  toApiSendInvoiceBatch,
} from "./mappers";

const INVOICES = "/invoices";
const PAYMENTS = "/payments";
const FINANCE = "/finance";

export const invoicingApi = {
  // ──────────────────────────────────────────────────────────────────────────
  // INVOICES LIST
  // ──────────────────────────────────────────────────────────────────────────

  getAll: async (filters?: InvoiceFilters): Promise<PaginatedInvoices> => {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.clientId) params.append("client_id", filters.clientId);
    if (filters?.emailDispatch)
      params.append("email_dispatch", filters.emailDispatch);
    if (filters?.cobro) params.append("cobro", filters.cobro);
    if (filters?.receiverRfc)
      params.append("receiver_rfc", filters.receiverRfc);
    if (filters?.dateFrom) params.append("date_from", filters.dateFrom);
    if (filters?.dateTo) params.append("date_to", filters.dateTo);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.limit) params.append("limit", String(filters.limit));
    if (filters?.sortBy) params.append("sort_by", filters.sortBy);
    if (filters?.sortOrder) params.append("sort_order", filters.sortOrder);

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

  /** F0 D.3 — preparación + bolsa de timbres (FA11). */
  getStampingReadiness: async (): Promise<StampingReadiness> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${INVOICES}/stamping-readiness`,
    );
    return mapStampingReadiness(response.data);
  },

  /** A1-F1 — Carta Porte en «Antes de timbrar». */
  getCartaPorteReadiness: async (
    query: CartaPorteReadinessQuery,
  ): Promise<CartaPorteReadiness> => {
    const params = new URLSearchParams();
    if ("tripId" in query && query.tripId) {
      params.append("trip_id", query.tripId);
    }
    if ("invoiceId" in query && query.invoiceId) {
      params.append("invoice_id", query.invoiceId);
    }
    if (query.billingScope) {
      params.append("billing_scope", query.billingScope);
    }
    if (typeof query.attachCartaPorte === "boolean") {
      params.append(
        "attach_carta_porte",
        query.attachCartaPorte ? "true" : "false",
      );
    }
    const qs = params.toString();
    const response = await apiClient.get<{ data: unknown }>(
      `${INVOICES}/carta-porte-readiness${qs ? `?${qs}` : ""}`,
    );
    return mapCartaPorteReadiness(response.data);
  },

  /**
   * Workbench tipado Pendientes·Enviadas (GET /invoices/dispatch-documents).
   */
  listDispatchDocuments: async (
    filters: DispatchDocumentsFilters,
  ): Promise<PaginatedDispatchDocuments> => {
    const params = new URLSearchParams();
    params.append("bucket", filters.bucket);
    if (filters.documentKind && filters.documentKind !== "all") {
      params.append("document_kind", filters.documentKind);
    } else if (filters.documentKind === "all") {
      params.append("document_kind", "all");
    }
    if (filters.dateFrom) params.append("date_from", filters.dateFrom);
    if (filters.dateTo) params.append("date_to", filters.dateTo);
    if (filters.search) params.append("search", filters.search);
    if (filters.month) params.append("month", filters.month);
    if (filters.page) params.append("page", String(filters.page));
    if (filters.limit) params.append("limit", String(filters.limit));
    if (filters.howItSends) {
      params.append("how_it_sends", filters.howItSends);
    }

    const response = await apiClient.get<{
      data: unknown[];
      pagination: ApiPagination;
    }>(`${INVOICES}/dispatch-documents?${params.toString()}`);

    return {
      data: (response.data as unknown[]).map((item) =>
        mapDispatchDocumentItem(item),
      ),
      pagination: {
        page: response.pagination.page,
        limit: response.pagination.limit,
        total: response.pagination.total,
        totalPages: response.pagination.total_pages,
      },
    };
  },

  // ──────────────────────────────────────────────────────────────────────────
  // INVOICE DETAIL
  // ──────────────────────────────────────────────────────────────────────────

  getById: async (id: string): Promise<Invoice> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${INVOICES}/${id}`,
    );
    return mapInvoice(response.data as Record<string, unknown>);
  },

  // ──────────────────────────────────────────────────────────────────────────
  // CREATE / UPDATE / DELETE
  // ──────────────────────────────────────────────────────────────────────────

  create: async (payload: CreateInvoicePayload): Promise<Invoice> => {
    const response = await apiClient.post<{ data: unknown; message: string }>(
      INVOICES,
      toApiCreateInvoice(payload),
    );
    return mapInvoice(response.data as Record<string, unknown>);
  },

  update: async (
    id: string,
    payload: UpdateInvoicePayload,
  ): Promise<Invoice> => {
    const response = await apiClient.put<{ data: unknown }>(
      `${INVOICES}/${id}`,
      toApiUpdateInvoice(payload),
    );
    return mapInvoice(response.data as Record<string, unknown>);
  },

  /** Post-timbre: solo nota interna (O8). */
  updateInternalNotes: async (
    id: string,
    payload: UpdateInternalNotesPayload,
  ): Promise<Invoice> => {
    const response = await apiClient.patch<{ data: unknown; message?: string }>(
      `${INVOICES}/${id}/internal-notes`,
      toApiUpdateInternalNotes(payload),
    );
    return mapInvoice(response.data as Record<string, unknown>);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`${INVOICES}/${id}`);
  },

  // ──────────────────────────────────────────────────────────────────────────
  // STAMP / CANCEL
  // ──────────────────────────────────────────────────────────────────────────

  stamp: async (id: string): Promise<Invoice> => {
    const response = await apiClient.post<{ data: unknown }>(
      `${INVOICES}/${id}/stamp`,
    );
    return mapInvoice(response.data as Record<string, unknown>);
  },

  cancel: async (
    id: string,
    payload: CancelInvoicePayload,
  ): Promise<Invoice> => {
    const response = await apiClient.post<{ data: unknown }>(
      `${INVOICES}/${id}/cancel`,
      toApiCancelInvoice(payload),
    );
    return mapInvoice(response.data as Record<string, unknown>);
  },

  /** F0 D.2 X8 — recuperar timbre sin respuesta (PAC stamped). */
  consultPac: async (id: string): Promise<ConsultPacResult> => {
    const response = await apiClient.post<{ data: unknown; message?: string }>(
      `${INVOICES}/${id}/consult-pac`,
    );
    return mapConsultPacResult(response.data);
  },

  /** F0 D.2 X7 — consultar estado SAT sin reenviar cancelación. */
  consultSatStatus: async (id: string): Promise<SatStatusResult> => {
    const response = await apiClient.post<{ data: unknown }>(
      `${INVOICES}/${id}/sat-status`,
    );
    return mapSatStatusResult(response.data);
  },

  /** F0 D.2 X9 — acuse de cancelación (base64). */
  getCancellationReceipt: async (
    id: string,
  ): Promise<CancellationReceipt> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${INVOICES}/${id}/cancellation-receipt`,
    );
    return mapCancellationReceipt(response.data);
  },

  substituteStampedInvoice: async (
    id: string,
    payload: SubstituteStampedInvoicePayload,
  ): Promise<SubstituteStampedInvoiceResult> => {
    const response = await apiClient.post<{
      data: { replacement: unknown; original: unknown };
    }>(`${INVOICES}/${id}/substitute`, toApiSubstituteStampedInvoice(payload));
    const d = response.data;
    return {
      replacement: mapInvoice(d.replacement as Record<string, unknown>),
      original: mapInvoice(d.original as Record<string, unknown>),
    };
  },

  resumeSubstitutionCancel: async (
    id: string,
    payload: { cancellationReason: string },
  ): Promise<SubstituteStampedInvoiceResult> => {
    const response = await apiClient.post<{
      data: { replacement: unknown; original: unknown };
    }>(`${INVOICES}/${id}/resume-substitution-cancel`, {
      cancellation_reason: payload.cancellationReason,
    });
    const d = response.data;
    return {
      replacement: mapInvoice(d.replacement as Record<string, unknown>),
      original: mapInvoice(d.original as Record<string, unknown>),
    };
  },

  getSendRecipients: async (id: string): Promise<InvoiceSendRecipients> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${INVOICES}/${id}/send-recipients`,
    );
    return mapInvoiceSendRecipients(response.data);
  },

  /**
   * Destinatarios de envío por payment (REP) — shape idéntico a invoice.
   * GET /payments/:paymentId/send-recipients
   */
  getPaymentSendRecipients: async (
    paymentId: string,
  ): Promise<InvoiceSendRecipients> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${PAYMENTS}/${paymentId}/send-recipients`,
    );
    return mapInvoiceSendRecipients(response.data);
  },

  /**
   * Envío unitario = batch de 1 grupo → 202 Accepted (P11 / T6′).
   * No espera SMTP; el job arma ZIP(1) + link.
   */
  sendInvoice: async (
    id: string,
    payload: SendInvoicePayload,
  ): Promise<SendInvoiceBatchResult> => {
    const response = await apiClient.post<{ data: unknown; message: string }>(
      `${INVOICES}/${id}/send`,
      toApiSendInvoice(payload),
    );
    return mapSendInvoiceBatchResult(response.data);
  },

  /**
   * Digest por cliente (POST /invoices/send-batch) → 202 + batch_id (F2′/F4′).
   * Workbench: un POST con todos los grupos-cliente del lote.
   */
  sendInvoicesBatch: async (
    payload: SendInvoiceBatchPayload,
  ): Promise<SendInvoiceBatchResult> => {
    const response = await apiClient.post<{ data: unknown; message: string }>(
      `${INVOICES}/send-batch`,
      toApiSendInvoiceBatch(payload),
    );
    return mapSendInvoiceBatchResult(response.data);
  },

  /**
   * Poll de lote encolado (GET /invoices/send-batches/:batchId) — TEC §E.3.
   */
  getSendBatchStatus: async (batchId: string): Promise<SendBatchPollResult> => {
    const response = await apiClient.get<{ data: unknown }>(
      `${INVOICES}/send-batches/${batchId}`,
    );
    return mapSendBatchPollResult(response.data);
  },

  // ──────────────────────────────────────────────────────────────────────────
  // PAYMENTS
  // ──────────────────────────────────────────────────────────────────────────

  getPayments: async (invoiceId: string): Promise<Payment[]> => {
    const response = await apiClient.get<{ data: unknown[] }>(
      `${INVOICES}/${invoiceId}/payments`,
    );
    return (response.data as unknown[]).map((payment) =>
      mapPayment(payment as Record<string, unknown>),
    );
  },

  registerPayment: async (
    invoiceId: string,
    payload: CreatePaymentPayload,
  ): Promise<Payment> => {
    const response = await apiClient.post<{ data: unknown }>(
      `${INVOICES}/${invoiceId}/payments`,
      toApiCreatePayment(payload),
    );
    return mapPayment(response.data as Record<string, unknown>);
  },

  retryRepStamp: async (
    invoiceId: string,
    paymentId: string,
  ): Promise<Payment> => {
    const response = await apiClient.post<{ data: unknown }>(
      `${INVOICES}/${invoiceId}/payments/${paymentId}/retry-rep`,
    );
    return mapPayment(response.data as Record<string, unknown>);
  },

  downloadRepXmlById: async (
    invoiceId: string,
    paymentId: string,
    filename = "rep.xml",
  ): Promise<void> => {
    const axios = apiClient.getAxiosInstance();
    const response = await axios.get<Blob>(
      `${INVOICES}/${invoiceId}/payments/${paymentId}/xml`,
      { responseType: "blob" },
    );
    const resolved = resolveDownloadFileName(
      response.headers as Record<string, unknown>,
      filename,
    );
    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: "application/xml;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = resolved;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  openRepPdf: async (
    invoiceId: string,
    paymentId: string,
    filename = "rep.pdf",
  ): Promise<void> => {
    const axios = apiClient.getAxiosInstance();
    const response = await axios.get<Blob>(
      `${INVOICES}/${invoiceId}/payments/${paymentId}/pdf`,
      { responseType: "blob" },
    );
    const resolved = resolveDownloadFileName(
      response.headers as Record<string, unknown>,
      filename,
    );
    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: "application/pdf" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = resolved;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  // ──────────────────────────────────────────────────────────────────────────
  // PDF / XML
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Abre el PDF de la factura en una nueva pestaña.
   * Usa GET /invoices/:id/pdf (genera on-demand si no existe).
   * Basename: Content-Disposition del API; fallback genérico `cfdi.pdf` si falta header.
   * `serieFolio` se ignora para el nombre (compat de firma con callers).
   * Añade `?refresh=1` para forzar regeneración (p. ej. tras cambios en la plantilla o en Carta Porte).
   */
  openPdf: async (
    id: string,
    _serieFolio?: string,
    options?: { refresh?: boolean },
  ): Promise<void> => {
    const axios = apiClient.getAxiosInstance();
    const qs = options?.refresh ? "?refresh=1" : "";
    const response = await axios.get<Blob>(`${INVOICES}/${id}/pdf${qs}`, {
      responseType: "blob",
    });
    const resolved = resolveDownloadFileName(
      response.headers as Record<string, unknown>,
      "cfdi.pdf",
    );
    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: "application/pdf" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = resolved;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  downloadXmlById: async (
    id: string,
    _serieFolio?: string,
  ): Promise<void> => {
    const axios = apiClient.getAxiosInstance();
    const response = await axios.get<Blob>(`${INVOICES}/${id}/xml`, {
      responseType: "blob",
    });
    const resolved = resolveDownloadFileName(
      response.headers as Record<string, unknown>,
      "cfdi.xml",
    );
    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: "application/xml;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = resolved;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  // ──────────────────────────────────────────────────────────────────────────
  // PREFILL
  // ──────────────────────────────────────────────────────────────────────────

  getPrefillFromTrip: async (
    tripId: string,
    scope: InvoiceBillingScope = "primary_transport",
    legId?: string | null,
  ): Promise<InvoicePrefill> => {
    const params = new URLSearchParams();
    if (scope !== "primary_transport") params.set("scope", scope);
    if (legId) params.set("leg_id", legId);
    const qs = params.toString() ? `?${params.toString()}` : "";
    const response = await apiClient.get<{ data: unknown }>(
      `${FINANCE}/prefill/${tripId}${qs}`,
    );
    return mapInvoicePrefill(response.data as Record<string, unknown>);
  },
};

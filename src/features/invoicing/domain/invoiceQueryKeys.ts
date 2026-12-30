import type {
  DispatchDocumentsFilters,
  InvoiceBillingScope,
  InvoiceFilters,
} from "./entities";

/**
 * Query keys de facturación — contrato de invalidación (barrido T1).
 * Mutaciones deben invalidar vía estas keys o `invalidateInvoiceQueries`.
 */
export const invoiceQueryKeys = {
  all: ["invoices"] as const,
  lists: () => [...invoiceQueryKeys.all, "list"] as const,
  list: (filters?: InvoiceFilters) =>
    [...invoiceQueryKeys.lists(), filters] as const,
  dispatchDocuments: () =>
    [...invoiceQueryKeys.all, "dispatch-documents"] as const,
  dispatchDocumentsList: (filters?: DispatchDocumentsFilters) =>
    [...invoiceQueryKeys.dispatchDocuments(), filters] as const,
  details: () => [...invoiceQueryKeys.all, "detail"] as const,
  detail: (id: string) => [...invoiceQueryKeys.details(), id] as const,
  /** HS-18: lectura propia del diálogo de eliminar; no rehidrata el formulario abierto. */
  tripRateOnDelete: (id: string) =>
    [...invoiceQueryKeys.detail(id), "trip-rate-on-delete"] as const,
  payments: (id: string) =>
    [...invoiceQueryKeys.detail(id), "payments"] as const,
  prefills: () => [...invoiceQueryKeys.all, "prefill"] as const,
  prefill: (
    tripId: string,
    scope: InvoiceBillingScope = "primary_transport",
    legId?: string | null,
  ) => [...invoiceQueryKeys.prefills(), tripId, scope, legId ?? null] as const,
  sendRecipients: (id: string) =>
    [...invoiceQueryKeys.detail(id), "send-recipients"] as const,
  paymentSendRecipients: (paymentId: string) =>
    [...invoiceQueryKeys.all, "payment-send-recipients", paymentId] as const,
  stampingReadiness: () =>
    [...invoiceQueryKeys.all, "stamping-readiness"] as const,
  /** A1-F1 — revisión Carta Porte antes de timbrar. */
  cartaPorteReadiness: (params: {
    tripId?: string | null;
    invoiceId?: string | null;
    billingScope?: string | null;
    attachCartaPorte?: boolean | null;
  }) =>
    [
      ...invoiceQueryKeys.all,
      "carta-porte-readiness",
      params.tripId ?? null,
      params.invoiceId ?? null,
      params.billingScope ?? null,
      params.attachCartaPorte ?? null,
    ] as const,
  /** F0 D.2 X9 — acuse de cancelación (on demand). */
  cancellationReceipt: (id: string) =>
    [...invoiceQueryKeys.detail(id), "cancellation-receipt"] as const,
};

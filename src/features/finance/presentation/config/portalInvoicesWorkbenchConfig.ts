/**
 * F7 / CP1–CP3 — buckets de Mis facturas por estado de pago.
 * «Vencida» vive dentro de Por pagar (artboard MisFacturas).
 */

export const PORTAL_INVOICE_PAYMENT_BUCKETS = [
  "por_pagar",
  "pagadas",
  "canceladas",
] as const;

export type PortalInvoicePaymentBucketId =
  (typeof PORTAL_INVOICE_PAYMENT_BUCKETS)[number];

export const DEFAULT_PORTAL_INVOICE_PAYMENT_BUCKET: PortalInvoicePaymentBucketId =
  "por_pagar";

export function isPortalInvoicePaymentBucket(
  value: string | null | undefined,
): value is PortalInvoicePaymentBucketId {
  return (
    value === "por_pagar" || value === "pagadas" || value === "canceladas"
  );
}

/**
 * Cierre V5 A2 — bucket del portal → `portal_payment_status` de `GET /invoices`.
 * PUNTO DE MAPEO del contrato: si el API usa otros valores, ajustar aquí.
 */
export const PORTAL_BUCKET_PAYMENT_STATUS_FILTER: Record<
  PortalInvoicePaymentBucketId,
  "por_pagar" | "pagada" | "cancelada"
> = {
  por_pagar: "por_pagar",
  pagadas: "pagada",
  canceladas: "cancelada",
};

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

/** Ruta del detalle de un cobro. */
export function chargeDetailHref(tenantId: string, invoiceId: string): string {
  return `/platform/billing/ar/${encodeURIComponent(tenantId)}/${encodeURIComponent(invoiceId)}`;
}

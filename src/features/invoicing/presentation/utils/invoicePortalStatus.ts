import type { InvoiceStatus } from "../../domain";
import { invoicingCopy } from "../copy/invoicingCopy";

export type PortalPaymentStatus =
  | "por_pagar"
  | "vencida"
  | "pagada"
  | "cancelada";

const PORTAL_PAYMENT_LABELS = invoicingCopy.detail.portalPaymentStatusLabels;

/**
 * F7 / X22=A — label de estado portal por pago.
 * Prefiere `portalPaymentStatus` del API (CP2); fallback D13 solo si falta.
 */
export function resolveInvoicePortalStatusLabel(
  status: InvoiceStatus,
  portalPaymentStatus?: PortalPaymentStatus | null,
): string {
  if (portalPaymentStatus) {
    return PORTAL_PAYMENT_LABELS[portalPaymentStatus];
  }
  return invoicingCopy.detail.statusLabelsClient[status];
}

export function portalPaymentStatusBadgeVariant(
  status: PortalPaymentStatus | null | undefined,
): "info" | "warning" | "success" | "destructive" | "secondary" {
  switch (status) {
    case "por_pagar":
      return "info";
    case "vencida":
      return "warning";
    case "pagada":
      return "success";
    case "cancelada":
      return "destructive";
    default:
      return "secondary";
  }
}

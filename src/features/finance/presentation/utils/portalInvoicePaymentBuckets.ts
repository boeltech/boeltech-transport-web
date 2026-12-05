import type { WorkbenchBucket, WorkbenchBucketTone } from "@shared/ui/page-shells";
import type {
  FinanceInvoiceListItem,
  FinancePortalBucketCounts,
  FinancePortalPaymentStatus,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import type { PortalInvoicePaymentBucketId } from "../config/portalInvoicesWorkbenchConfig";

const portalCopy = financeCopy.page.portal;

export type PortalPaymentBucketCounts = Record<
  PortalInvoicePaymentBucketId,
  number
>;

export function resolvePortalPaymentStatus(
  invoice: FinanceInvoiceListItem,
): FinancePortalPaymentStatus | null {
  if (invoice.portalPaymentStatus) return invoice.portalPaymentStatus;
  // Fallback mínimo si el enrich aún no llegó (no inventar vencimiento).
  if (invoice.status === "cancelled" || invoice.status === "cancellation_pending") {
    return "cancelada";
  }
  if (invoice.status === "draft" || invoice.status === "stamping") {
    return null;
  }
  if (invoice.balanceDue <= 0.009) return "pagada";
  return "por_pagar";
}

export function matchesPortalPaymentBucket(
  invoice: FinanceInvoiceListItem,
  bucket: PortalInvoicePaymentBucketId,
): boolean {
  const status = resolvePortalPaymentStatus(invoice);
  if (!status) return false;
  if (bucket === "por_pagar") {
    return status === "por_pagar" || status === "vencida";
  }
  if (bucket === "pagadas") return status === "pagada";
  return status === "cancelada";
}

export function countPortalPaymentBuckets(
  invoices: readonly FinanceInvoiceListItem[],
): PortalPaymentBucketCounts {
  const counts: PortalPaymentBucketCounts = {
    por_pagar: 0,
    pagadas: 0,
    canceladas: 0,
  };
  for (const invoice of invoices) {
    if (matchesPortalPaymentBucket(invoice, "por_pagar")) counts.por_pagar += 1;
    else if (matchesPortalPaymentBucket(invoice, "pagadas")) counts.pagadas += 1;
    else if (matchesPortalPaymentBucket(invoice, "canceladas")) {
      counts.canceladas += 1;
    }
  }
  return counts;
}

/** A2 — conteos del servidor (todas las facturas del cliente) → ids de bucket. */
export function portalBucketCountsFromServer(
  counts: FinancePortalBucketCounts,
): PortalPaymentBucketCounts {
  return {
    por_pagar: counts.porPagar,
    pagadas: counts.pagada,
    canceladas: counts.cancelada,
  };
}

function toneFor(
  bucket: PortalInvoicePaymentBucketId,
  count: number,
): WorkbenchBucketTone {
  if (count <= 0) return "default";
  if (bucket === "por_pagar") return "warning";
  if (bucket === "pagadas") return "success";
  return "destructive";
}

export function mapPortalPaymentBuckets(params: {
  counts: PortalPaymentBucketCounts;
  activeBucket: PortalInvoicePaymentBucketId;
  onBucketChange: (bucket: PortalInvoicePaymentBucketId) => void;
}): WorkbenchBucket[] {
  const { counts, activeBucket, onBucketChange } = params;
  return (Object.keys(counts) as PortalInvoicePaymentBucketId[]).map(
    (bucket) => ({
      id: bucket,
      label: portalCopy.paymentBucketLabels[bucket],
      count: counts[bucket],
      isActive: activeBucket === bucket,
      onClick: () => onBucketChange(bucket),
      tone: toneFor(bucket, counts[bucket]),
    }),
  );
}

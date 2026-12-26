import type { WorkbenchBucket, WorkbenchBucketTone } from "@shared/ui/page-shells";
import type { TripListItem } from "@features/trips/domain";
import { shouldOpenInvoiceCreateFromFinanceHub } from "@features/invoicing";
import {
  INVOICEABLE_WORKBENCH_BUCKETS,
  type InvoiceableBucketId,
} from "../config/invoiceableWorkbenchConfig";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { financeCopy } from "../copy";

const copy = financeCopy.invoiceable.workbench;

// ============================================================================
// CLASSIFICATION
// ============================================================================

/**
 * Clasifica un viaje de la cola invoiceable.
 * Lockstep con API `classifyInvoiceableBucket` (PreStampV2 flags).
 * Un RFC de Carta Porte faltante solo detiene el flete: el viaje en falso y las
 * porciones de prorrateo no la llevan.
 */
export function classifyInvoiceableBucket(
  trip: TripListItem,
): InvoiceableBucketId {
  if (shouldOpenInvoiceCreateFromFinanceHub(trip)) {
    const lacksCartaPorteRfc =
      trip.operationalOutcome !== "false_trip" &&
      Boolean(trip.invoicing.cartaPorteBlockReason);
    return lacksCartaPorteRfc ? "blocked" : "ready";
  }
  if (
    trip.invoicing.hasActiveSplit &&
    trip.invoicing.canGenerateSplitShareInvoice
  ) {
    return "proration_pending";
  }
  return "blocked";
}

/** Splits a list of trips into per-bucket groups (tests / helpers). */
export function partitionTripsByBucket(
  trips: TripListItem[],
): Record<InvoiceableBucketId, TripListItem[]> {
  const result: Record<InvoiceableBucketId, TripListItem[]> = {
    ready: [],
    proration_pending: [],
    blocked: [],
  };

  for (const trip of trips) {
    result[classifyInvoiceableBucket(trip)].push(trip);
  }

  return result;
}

// ============================================================================
// COUNTS
// ============================================================================

export interface InvoiceableBucketCounts {
  ready: number;
  proration_pending: number;
  blocked: number;
}

/** Cuenta buckets sobre una lista ya cargada (tests; la página usa summary API). */
export function countTripsByBucket(
  trips: TripListItem[],
): InvoiceableBucketCounts {
  const counts: InvoiceableBucketCounts = {
    ready: 0,
    proration_pending: 0,
    blocked: 0,
  };

  for (const trip of trips) {
    counts[classifyInvoiceableBucket(trip)]++;
  }

  return counts;
}

export function countsFromInvoiceableSummary(summary: {
  ready: number;
  prorationPending: number;
  blocked: number;
}): InvoiceableBucketCounts {
  return {
    ready: summary.ready,
    proration_pending: summary.prorationPending,
    blocked: summary.blocked,
  };
}

// ============================================================================
// BUCKET → WorkbenchBucket[] MAPPER
// ============================================================================

function toneForBucket(
  bucket: InvoiceableBucketId,
  count: number,
): WorkbenchBucketTone {
  if (count <= 0) return "default";
  if (bucket === "ready") return "success";
  if (bucket === "blocked") return "warning";
  return "default";
}

export interface MapInvoiceableWorkbenchBucketsParams {
  counts: InvoiceableBucketCounts;
  activeBucket: InvoiceableBucketId;
  onBucketChange: (bucket: InvoiceableBucketId) => void;
  /** Override copy del bucket Bloqueados (contador = escala a operación). */
  blockedDescription?: string;
  /**
   * P1-8 (`Operate-Facturacion-PorFacturar`): meta de «Listas para facturar» =
   * importe del bucket (`ready_amount` del summary), en mono. Sin importe → sin meta.
   */
  readyAmount?: number;
}

export function mapInvoiceableWorkbenchBuckets({
  counts,
  activeBucket,
  onBucketChange,
  blockedDescription,
  readyAmount,
}: MapInvoiceableWorkbenchBucketsParams): WorkbenchBucket[] {
  const readyMeta =
    counts.ready > 0 && readyAmount != null && readyAmount > 0
      ? formatMxCurrency(readyAmount)
      : undefined;

  return INVOICEABLE_WORKBENCH_BUCKETS.map((bucket) => ({
    id: bucket,
    label: copy.buckets[bucket],
    description:
      bucket === "ready"
        ? readyMeta
        : bucket === "blocked"
          ? (blockedDescription ?? copy.bucketDescriptions.blocked)
          : copy.bucketDescriptions[bucket],
    descriptionMono: bucket === "ready" && readyMeta != null,
    count: counts[bucket],
    isActive: activeBucket === bucket,
    onClick: () => onBucketChange(bucket),
    tone: toneForBucket(bucket, counts[bucket]),
  }));
}

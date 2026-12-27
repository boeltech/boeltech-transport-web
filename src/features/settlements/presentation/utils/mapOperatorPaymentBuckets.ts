import type { WorkbenchBucket } from "@shared/ui/page-shells";
import type { OperatorPaymentReadinessSummary } from "../../domain/entities";
import type { OperatorPaymentListChip } from "../../domain/enums";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList;

/** Orden del riel: el inicial primero, para que a 390 px abra a la vista. */
export const OPERATOR_PAYMENT_BUCKETS: readonly OperatorPaymentListChip[] = [
  "needs_attention",
  "all",
  "no_template",
  "scheduled",
];

/** `?bucket=` → bucket; `null` si falta o no se reconoce. */
export function parseOperatorPaymentBucket(
  raw: string | null,
): OperatorPaymentListChip | null {
  return OPERATOR_PAYMENT_BUCKETS.find((bucket) => bucket === raw) ?? null;
}

function countForBucket(
  bucket: OperatorPaymentListChip,
  summary: OperatorPaymentReadinessSummary,
): number {
  switch (bucket) {
    case "needs_attention":
      return summary.needsAttention;
    case "all":
      return summary.all;
    case "no_template":
      return summary.noTemplate;
    case "scheduled":
      return summary.scheduled;
  }
}

function toneForBucket(
  bucket: OperatorPaymentListChip,
  count: number,
): WorkbenchBucket["tone"] {
  if (count <= 0) return "default";
  if (bucket === "needs_attention") return "warning";
  if (bucket === "no_template") return "destructive";
  return "default";
}

/** `summary: null` = primera carga: el shell dibuja skeleton en lugar del conteo. */
export function mapOperatorPaymentBuckets({
  summary,
  activeBucket,
  onBucketChange,
}: {
  summary: OperatorPaymentReadinessSummary | null;
  activeBucket: OperatorPaymentListChip;
  onBucketChange: (bucket: OperatorPaymentListChip) => void;
}): WorkbenchBucket[] {
  return OPERATOR_PAYMENT_BUCKETS.map((bucket) => {
    const count = summary ? countForBucket(bucket, summary) : 0;
    const isNone = summary !== null && count === 0 && bucket !== "all";
    return {
      id: bucket,
      label: copy.buckets[bucket].label,
      description: isNone ? copy.bucketNone : copy.buckets[bucket].hint,
      count,
      isActive: bucket === activeBucket,
      onClick: () => onBucketChange(bucket),
      tone: toneForBucket(bucket, count),
    };
  });
}

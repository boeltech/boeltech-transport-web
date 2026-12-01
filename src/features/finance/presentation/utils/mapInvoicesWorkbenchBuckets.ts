import type { WorkbenchBucket, WorkbenchBucketTone } from "@shared/ui/page-shells";
import {
  INVOICES_WORKBENCH_CONSULTATION_BUCKETS,
  INVOICES_WORKBENCH_TASK_BUCKETS,
  type InvoicesWorkbenchBucketId,
} from "../config/invoicesWorkbenchConfig";
import { financeCopy } from "../copy";

const workbenchCopy = financeCopy.invoices.workbench;

export type InvoicesTaskBucketCounts = {
  requires_attention: number;
  drafts: number;
  unsent: number;
  vigentes: number;
  cancellation_pending: number;
  cancelled: number;
};

export type InvoicesWorkbenchBucketVariant = "task" | "consultation";

function toneForBucket(
  bucket: Exclude<InvoicesWorkbenchBucketId, "all">,
  count: number,
): WorkbenchBucketTone {
  if (count <= 0) return "default";
  if (bucket === "requires_attention") return "destructive";
  if (bucket === "unsent" || bucket === "cancellation_pending") return "warning";
  if (bucket === "vigentes") return "success";
  if (bucket === "cancelled") return "destructive";
  return "default";
}

export interface MapInvoicesWorkbenchBucketsParams {
  counts: InvoicesTaskBucketCounts;
  activeBucket: InvoicesWorkbenchBucketId;
  onBucketChange: (bucket: InvoicesWorkbenchBucketId) => void;
  /** F6 / RL5: `consultation` = sin Requieren atención ni Sin enviar. */
  variant?: InvoicesWorkbenchBucketVariant;
}

export function mapInvoicesWorkbenchBuckets({
  counts,
  activeBucket,
  onBucketChange,
  variant = "task",
}: MapInvoicesWorkbenchBucketsParams): WorkbenchBucket[] {
  const bucketIds =
    variant === "consultation"
      ? INVOICES_WORKBENCH_CONSULTATION_BUCKETS
      : INVOICES_WORKBENCH_TASK_BUCKETS;

  return bucketIds.map((bucket) => ({
    id: bucket,
    label: workbenchCopy.bucketLabels[bucket],
    description: workbenchCopy.bucketDescriptions[bucket],
    count: counts[bucket],
    isActive: activeBucket === bucket,
    onClick: () =>
      onBucketChange(activeBucket === bucket ? "all" : bucket),
    tone: toneForBucket(bucket, counts[bucket]),
  }));
}

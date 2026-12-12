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

export type InvoicesWorkbenchBucketMeta = {
  text: string;
  mono?: boolean;
  /** W17 — el meta dice el alcance (p. ej. «en dic 2026») también con 0. */
  showWhenZero?: boolean;
};

function toneForBucket(
  bucket: Exclude<InvoicesWorkbenchBucketId, "all">,
  count: number,
): WorkbenchBucketTone {
  if (count <= 0) return "default";
  if (bucket === "requires_attention") return "destructive";
  if (bucket === "unsent" || bucket === "cancellation_pending") return "warning";
  if (bucket === "vigentes") return "success";
  // P2-34: Canceladas es historial — neutro, sin punto rojo.
  return "default";
}

export interface MapInvoicesWorkbenchBucketsParams {
  counts: InvoicesTaskBucketCounts;
  activeBucket: InvoicesWorkbenchBucketId;
  onBucketChange: (bucket: InvoicesWorkbenchBucketId) => void;
  /** F6 / RL5: `consultation` = sin Requieren atención ni Sin enviar. */
  variant?: InvoicesWorkbenchBucketVariant;
  /**
   * Meta viva cuando count > 0 (montos / breakdown).
   * Si falta, se usa el subtítulo estático del copy — sin inventar cifras.
   */
  metaByBucket?: Partial<
    Record<Exclude<InvoicesWorkbenchBucketId, "all">, InvoicesWorkbenchBucketMeta>
  >;
}

export function mapInvoicesWorkbenchBuckets({
  counts,
  activeBucket,
  onBucketChange,
  variant = "task",
  metaByBucket,
}: MapInvoicesWorkbenchBucketsParams): WorkbenchBucket[] {
  const bucketIds =
    variant === "consultation"
      ? INVOICES_WORKBENCH_CONSULTATION_BUCKETS
      : INVOICES_WORKBENCH_TASK_BUCKETS;

  return bucketIds.map((bucket) => {
    const count = counts[bucket];
    const meta = metaByBucket?.[bucket];
    const liveMeta = count > 0 || meta?.showWhenZero ? meta : undefined;
    return {
      id: bucket,
      label: workbenchCopy.bucketLabels[bucket],
      description: liveMeta?.text ?? workbenchCopy.bucketDescriptions[bucket],
      descriptionMono: liveMeta?.mono === true,
      count,
      isActive: activeBucket === bucket,
      onClick: () =>
        onBucketChange(activeBucket === bucket ? "all" : bucket),
      tone: toneForBucket(bucket, count),
    };
  });
}

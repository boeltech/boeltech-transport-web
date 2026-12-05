/**
 * Configuración del workbench de Facturas (FA2 — buckets por tarea).
 *
 * «Timbrando» deja de ser bucket: esas filas viven en Requieren atención.
 */

import type { FinanceInvoiceListFilters } from "@features/finance/domain";

export type InvoicesWorkbenchBucketId =
  | "all"
  | "requires_attention"
  | "drafts"
  | "unsent"
  | "vigentes"
  | "cancellation_pending"
  | "cancelled";

/** Celdas del awareness strip (máx. 6). «Todas» no es celda. */
export const INVOICES_WORKBENCH_TASK_BUCKETS: Exclude<
  InvoicesWorkbenchBucketId,
  "all"
>[] = [
  "requires_attention",
  "drafts",
  "unsent",
  "vigentes",
  "cancellation_pending",
  "cancelled",
];

/**
 * F6 / RL5 — consulta sin `finance.read` (despachador): sin tareas admin
 * (Requieren atención · Sin enviar); solo estado documental.
 */
export const INVOICES_WORKBENCH_CONSULTATION_BUCKETS: Exclude<
  InvoicesWorkbenchBucketId,
  "all" | "requires_attention" | "unsent"
>[] = ["drafts", "vigentes", "cancellation_pending", "cancelled"];

export const DEFAULT_INVOICES_BUCKET: InvoicesWorkbenchBucketId = "all";

export const DEFAULT_INVOICES_CONSULTATION_BUCKET: InvoicesWorkbenchBucketId =
  "vigentes";

export function isInvoicesWorkbenchBucket(
  value: string,
): value is InvoicesWorkbenchBucketId {
  return (
    value === "all" ||
    INVOICES_WORKBENCH_TASK_BUCKETS.includes(
      value as Exclude<InvoicesWorkbenchBucketId, "all">,
    )
  );
}

/**
 * Alias de deep links anteriores (buckets por estado, pre-FA2) y del término
 * «issued» → bucket canónico. E10: `?bucket=issued` activa «Vigentes».
 */
const INVOICES_BUCKET_ALIASES: Record<string, InvoicesWorkbenchBucketId> = {
  issued: "vigentes",
  stamped: "vigentes",
  draft: "drafts",
};

/** Bucket canónico desde el valor de la URL (acepta alias); `null` si no aplica. */
export function resolveInvoicesWorkbenchBucket(
  value: string,
): InvoicesWorkbenchBucketId | null {
  if (isInvoicesWorkbenchBucket(value)) return value;
  return INVOICES_BUCKET_ALIASES[value] ?? null;
}

/**
 * Mapea bucket de tarea → filtros GET /invoices.
 * `requires_attention` no tiene un solo filtro: la página compone queries.
 */
export function bucketToListFilters(
  bucket: InvoicesWorkbenchBucketId,
): Pick<FinanceInvoiceListFilters, "status" | "emailDispatch" | "cobro"> {
  switch (bucket) {
    case "drafts":
      return { status: "draft" };
    case "unsent":
      return { status: "stamped", emailDispatch: "unsent" };
    case "vigentes":
      return { status: "stamped" };
    case "cancellation_pending":
      return { status: "cancellation_pending" };
    case "cancelled":
      return { status: "cancelled" };
    case "requires_attention":
    case "all":
    default:
      return {};
  }
}

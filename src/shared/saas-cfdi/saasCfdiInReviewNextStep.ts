/**
 * Next-step Operate para CFDI SaaS «En revisión» (pedido destrabar emisión · PRD D1).
 * Alineado a canRetry / canRequeueAfterOps del API — no inventa estados.
 */
export type SaasCfdiInReviewNextStep =
  | "retry"
  | "requeue_ops"
  | "fix_receiver"
  | "none";

export function saasCfdiInReviewNextStep(
  lastErrorKind: string | null | undefined,
): SaasCfdiInReviewNextStep {
  const kind = (lastErrorKind ?? "").trim().toLowerCase();
  if (!kind || kind === "transport" || kind === "unknown") return "retry";
  if (kind === "config" || kind === "auth") return "requeue_ops";
  if (kind === "validation") return "fix_receiver";
  return "none";
}

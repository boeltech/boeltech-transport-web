/**
 * Next-step Operate para CFDI SaaS «En revisión» (pedido destrabar emisión · PRD D1).
 * A1: CFDI40141 → fix_emitter (régimen emisor), no receptor.
 * Alineado a canRetry / canRequeueAfterOps del API — no inventa estados.
 */
export type SaasCfdiInReviewNextStep =
  | "retry"
  | "requeue_ops"
  | "fix_receiver"
  | "fix_emitter"
  | "none";

/** Códigos SAT/PAC de validación que apuntan al Emisor, no al receptor. */
const EMITTER_VALIDATION_CODES = new Set(["cfdi40141"]);

export function saasCfdiInReviewNextStep(
  lastErrorKind: string | null | undefined,
  lastErrorCode?: string | null,
): SaasCfdiInReviewNextStep {
  const kind = (lastErrorKind ?? "").trim().toLowerCase();
  if (!kind || kind === "transport" || kind === "unknown") return "retry";
  if (kind === "config" || kind === "auth") return "requeue_ops";
  if (kind === "validation") {
    const code = (lastErrorCode ?? "").trim().toLowerCase();
    if (code && EMITTER_VALIDATION_CODES.has(code)) return "fix_emitter";
    return "fix_receiver";
  }
  return "none";
}

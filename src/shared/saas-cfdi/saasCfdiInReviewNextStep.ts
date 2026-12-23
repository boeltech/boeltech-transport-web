/**
 * Next-step Operate para CFDI SaaS «En revisión» (pedido destrabar emisión · PRD D1).
 * A1: CFDI40141 → fix_emitter (régimen emisor), no receptor.
 * P0 PAC 401 Fecha: validation + código 401 / mensaje Fecha fuera de rango → retry (reloj/re-firma), no fix_receiver.
 * Cancelación sin terminar (la factura ya está timbrada) → retry_cancel, nunca un paso de timbrado.
 * Alineado a canRetry / canRequeueAfterOps del API — no inventa estados.
 */
export type SaasCfdiInReviewNextStep =
  | "retry_cancel"
  | "retry"
  | "requeue_ops"
  | "fix_receiver"
  | "fix_emitter"
  | "none";

/** Qué quedó en revisión según el API: el timbrado o la cancelación. */
export type SaasCfdiReviewKind = "stamp" | "cancel";

/** Respaldo cuando el API aún no manda `review_kind`. */
const CANCEL_REVIEW_CODES = new Set([
  "cancel_retry_exhausted",
  "cancel_rejected_by_receiver",
  "cancel_pending_timeout",
]);

/** Códigos SAT/PAC de validación que apuntan al Emisor, no al receptor. */
const EMITTER_VALIDATION_CODES = new Set(["cfdi40141"]);

/** Código PAC numérico de ventana de Fecha (Finkok) — no es dato del receptor. */
const FECHA_RANGE_PAC_CODES = new Set(["401"]);

/** Mensaje Finkok / ProFact de Fecha fuera de ventana (sin asumir código). */
export function isPacFechaOutOfRangeMessage(message: string | null | undefined): boolean {
  const msg = (message ?? "").trim().toLowerCase();
  if (!msg) return false;
  return (
    msg.includes("fecha y hora de generación fuera de rango") ||
    msg.includes("fecha fuera de rango") ||
    (msg.includes("fuera de rango") && msg.includes("fecha")) ||
    msg.includes("issued at out of range") ||
    msg.includes("pac_issued_at_out_of_range")
  );
}

export function saasCfdiInReviewNextStep(
  lastErrorKind: string | null | undefined,
  lastErrorCode?: string | null,
  lastErrorMessage?: string | null,
  reviewKind?: SaasCfdiReviewKind | null,
): SaasCfdiInReviewNextStep {
  const isCancel = reviewKind
    ? reviewKind === "cancel"
    : CANCEL_REVIEW_CODES.has((lastErrorCode ?? "").trim().toLowerCase());
  if (isCancel) return "retry_cancel";
  const kind = (lastErrorKind ?? "").trim().toLowerCase();
  if (!kind || kind === "transport" || kind === "unknown") return "retry";
  if (kind === "config" || kind === "auth") return "requeue_ops";
  if (kind === "validation") {
    const code = (lastErrorCode ?? "").trim().toLowerCase();
    if (code && EMITTER_VALIDATION_CODES.has(code)) return "fix_emitter";
    if (code && FECHA_RANGE_PAC_CODES.has(code)) return "retry";
    if (isPacFechaOutOfRangeMessage(lastErrorMessage)) return "retry";
    return "fix_receiver";
  }
  return "none";
}

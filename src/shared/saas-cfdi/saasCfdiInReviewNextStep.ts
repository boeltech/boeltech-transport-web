/**
 * Next-step Operate para CFDI SaaS «En revisión» (pedido destrabar emisión · PRD D1).
 * A1: CFDI40141 → fix_emitter (régimen emisor), no receptor.
 * P0 PAC 401 Fecha: validation + código 401 / mensaje Fecha fuera de rango → retry (reloj/re-firma), no fix_receiver.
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
): SaasCfdiInReviewNextStep {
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

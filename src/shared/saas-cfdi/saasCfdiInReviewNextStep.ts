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
  | "fix_receiver_requeue"
  /** Sustituta detenida por cambio de RFC: se corrige la ficha y sale sola; no se reintenta. */
  | "fix_receiver_rfc"
  /** Sustituta detenida porque su original ya está cancelada: ningún envío la libera. */
  | "held_original_cancelled"
  | "fix_emitter"
  /** El PAC rechazó los datos y el código no dice si son del cliente o del emisor. */
  | "fix_data"
  | "contact_support"
  | "none";

/** Qué quedó en revisión según el API: el timbrado o la cancelación. */
export type SaasCfdiReviewKind = "stamp" | "cancel";

/** Respaldo cuando el API aún no manda `review_kind`. */
const CANCEL_REVIEW_CODES = new Set([
  "cancel_retry_exhausted",
  "cancel_rejected_by_receiver",
  "cancel_pending_timeout",
  "cancel_not_reflected",
]);

/** Falta configurar al emisor: el único caso, junto con `auth`, que lleva a Emisor fiscal. */
const EMITTER_SETUP_CODES = new Set(["platform_emitter_incomplete", "platform_csd_missing"]);

/** Datos del cobro que la consola no puede corregir; reencolar volvería a fallar. */
const SUPPORT_CODES = new Set([
  "payment_form_unknown",
  "product_series_key_missing",
  "saas_cfdi_plan_name_required",
  "saas_cfdi_period_key_invalid",
  "saas_cfdi_concept_xsd",
  "saas_invoice_not_found",
]);

/** El timbrado quedó en duda o no se pudo leer: reintentar consulta antes de timbrar. */
const RETRY_CODES = new Set(["saas_cfdi_stamp_unconfirmed", "saas_cfdi_signed_xml_unreadable"]);

/** Complemento con datos de receptor distintos y otro RFC en la cuenta: se corrige y se reencola. */
export const SAAS_CFDI_COMPLEMENT_RECEIVER_DIFFERS_CODE = "complement_receiver_data_differs";

/** Reglas SAT del receptor: CFDI40143 (RFC) a CFDI40162 (uso). */
function isReceiverValidationCode(code: string): boolean {
  const n = Number(/^cfdi(\d{5})$/.exec(code)?.[1]);
  return n >= 40143 && n <= 40162;
}

export function isSaasCfdiCancelReview(code: string | null | undefined): boolean {
  return CANCEL_REVIEW_CODES.has((code ?? "").trim().toLowerCase());
}

export function isSaasCfdiEmitterSetupError(
  kind: string | null | undefined,
  code: string | null | undefined,
): boolean {
  return (
    (kind ?? "").trim().toLowerCase() === "auth" ||
    EMITTER_SETUP_CODES.has((code ?? "").trim().toLowerCase())
  );
}

/** Códigos SAT/PAC de validación que apuntan al Emisor, no al receptor. */
const EMITTER_VALIDATION_CODES = new Set(["cfdi40141"]);

/** Tasa de IVA del complemento de pago: el reintento arma otro archivo y lo resuelve. */
export const SAAS_CFDI_PAYMENT_TAX_RATE_CODE = "crp20260";

/** Código PAC numérico de ventana de Fecha (Finkok) — no es dato del receptor. */
const FECHA_RANGE_PAC_CODES = new Set(["401"]);

/** Mensaje Finkok de Fecha fuera de ventana (sin asumir código). */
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
    : isSaasCfdiCancelReview(lastErrorCode);
  if (isCancel) return "retry_cancel";
  const code = (lastErrorCode ?? "").trim().toLowerCase();
  if (SUPPORT_CODES.has(code)) return "contact_support";
  if (RETRY_CODES.has(code)) return "retry";
  if (code === "receiver_rfc_changed") return "fix_receiver_rfc";
  if (code === "original_cancelled_unconfirmed") return "held_original_cancelled";
  if (code === "receiver_incomplete" || code === SAAS_CFDI_COMPLEMENT_RECEIVER_DIFFERS_CODE) {
    return "fix_receiver_requeue";
  }
  // La nota no cabe en su factura: no la rechazó el PAC y el API no acepta reintentarla.
  if (code.startsWith("egreso_")) return "none";
  const kind = (lastErrorKind ?? "").trim().toLowerCase();
  if (!kind || kind === "transport" || kind === "unknown") return "retry";
  if (kind === "config" || kind === "auth") return "requeue_ops";
  if (kind === "validation") {
    if (code && EMITTER_VALIDATION_CODES.has(code)) return "fix_emitter";
    if (code === SAAS_CFDI_PAYMENT_TAX_RATE_CODE) return "retry";
    if (code && FECHA_RANGE_PAC_CODES.has(code)) return "retry";
    if (isPacFechaOutOfRangeMessage(lastErrorMessage)) return "retry";
    return !code || isReceiverValidationCode(code) ? "fix_receiver" : "fix_data";
  }
  return "none";
}

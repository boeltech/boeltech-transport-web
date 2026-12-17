/**
 * M2-0 — salida de un timbrado colgado (handoff-frontend-m2 §C).
 * Decisiones puras sobre el resultado de `POST /invoices/:id/consult-pac` y sobre
 * el 409 `INVOICE_STAMP_UNCONFIRMED` de `POST /invoices/:id/stamp`.
 */

import type { ConsultPacOutcome, ConsultPacResult } from "./entities";

export const INVOICE_STAMP_UNCONFIRMED_CODE = "INVOICE_STAMP_UNCONFIRMED";

/** `legacy`: API anterior a M2-0 que no trae `outcome` y no recuperó el timbre. */
export type ConsultPacFeedbackKind = ConsultPacOutcome | "legacy";

export interface ConsultPacFeedback {
  readonly kind: ConsultPacFeedbackKind;
  /** Solo en `unresponsive`; segundos redondeados hacia arriba a minutos enteros. */
  readonly retryAfterMinutes: number | null;
  /**
   * Solo en `unresponsive`: sin plazo y sin reintento no hay siguiente paso en
   * pantalla; se remite a soporte o administración.
   */
  readonly showSupportHint: boolean;
}

export function secondsToRetryMinutes(
  seconds: number | null | undefined,
): number | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.ceil(seconds / 60);
}

export function resolveConsultPacFeedback(
  result: Pick<
    ConsultPacResult,
    "recovered" | "outcome" | "canRetryStamp" | "retryAfterSeconds"
  >,
): ConsultPacFeedback {
  const kind: ConsultPacFeedbackKind =
    result.outcome ?? (result.recovered ? "stamped" : "legacy");
  if (kind !== "unresponsive") {
    return { kind, retryAfterMinutes: null, showSupportHint: false };
  }
  const retryAfterMinutes = secondsToRetryMinutes(result.retryAfterSeconds);
  return {
    kind,
    retryAfterMinutes,
    showSupportHint: retryAfterMinutes === null && !result.canRetryStamp,
  };
}

/**
 * «Reintentar timbrado»: solo con una factura que sigue colgada, la consulta de
 * esa misma factura lo permitió (`can_retry_stamp`) y el usuario puede ejecutar
 * facturas. En `released_to_draft` la acción es el «Timbrar» normal del borrador.
 */
export function canOfferRetryStamp(input: {
  result: Pick<ConsultPacResult, "outcome" | "canRetryStamp"> & {
    invoice: { id: string };
  } | null | undefined;
  invoice: { id: string; status: string };
  canExecute: boolean;
}): boolean {
  const { result, invoice, canExecute } = input;
  return (
    canExecute &&
    invoice.status === "stamping" &&
    result != null &&
    result.invoice.id === invoice.id &&
    result.outcome === "unresponsive" &&
    result.canRetryStamp === true
  );
}

export interface StampUnconfirmedInfo {
  readonly retryAfterSeconds: number | null;
}

/** 409 `INVOICE_STAMP_UNCONFIRMED` al timbrar (puede traer `details.retry_after_seconds`). */
export function parseStampUnconfirmed(
  error: unknown,
): StampUnconfirmedInfo | null {
  if (typeof error !== "object" || error === null) return null;
  const { code, details } = error as {
    code?: unknown;
    details?: unknown;
  };
  if (code !== INVOICE_STAMP_UNCONFIRMED_CODE) return null;
  const record =
    details && typeof details === "object" && !Array.isArray(details)
      ? (details as Record<string, unknown>)
      : {};
  const raw = Number(record.retry_after_seconds ?? record.retryAfterSeconds);
  return {
    retryAfterSeconds: Number.isFinite(raw) && raw > 0 ? raw : null,
  };
}

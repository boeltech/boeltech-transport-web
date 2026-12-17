/**
 * M2-0 O-2 — errores de transporte/conexión al PAC no son rechazo del SAT.
 * Tras `released_to_draft` el detalle no debe mostrar «Qué rechazó el SAT»
 * ni «Corregir y timbrar» por estos códigos (defensa UI aunque la API aún
 * conserve `last_stamp_error`).
 */

import type { InvoiceLastStampError } from "./entities";

const STAMP_TRANSPORT_OR_CONNECTION_CODES = new Set([
  "PAC_TRANSPORT_ERROR",
  "PAC_TIMEOUT",
  "TIMEOUT",
  "NETWORK_ERROR",
  "PAC_UNKNOWN_ERROR",
]);

function normalizeCode(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

/**
 * True when `lastStampError` refleja fallo de conexión/transporte con el PAC,
 * no una regla SAT que el operador deba corregir en el borrador.
 */
export function isStampTransportOrConnectionError(
  error:
    | Pick<InvoiceLastStampError, "code" | "pacCode">
    | null
    | undefined,
): boolean {
  if (!error) return false;
  const code = normalizeCode(error.code);
  if (code && STAMP_TRANSPORT_OR_CONNECTION_CODES.has(code)) return true;
  const pacCode = normalizeCode(error.pacCode);
  return Boolean(
    pacCode && STAMP_TRANSPORT_OR_CONNECTION_CODES.has(pacCode),
  );
}

/**
 * Rechazo SAT/PAC de validación: hay error y no es transporte/conexión.
 * Usado para panel «Qué rechazó el SAT» y rama `stamp_error` de Qué sigue.
 */
export function isSatRejectionStampError(
  error: InvoiceLastStampError | null | undefined,
): error is InvoiceLastStampError {
  if (!error) return false;
  if (!(error.message || error.code || error.pacCode || error.hint)) {
    return false;
  }
  return !isStampTransportOrConnectionError(error);
}

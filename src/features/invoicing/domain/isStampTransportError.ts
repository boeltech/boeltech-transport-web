/**
 * Origen de un error de timbrado, por el código que guarda el API (HS-45).
 * Solo un rechazo del PAC o del SAT se muestra como tal; una falla de conexión
 * no tiene panel (M2-0 O-2) y un código nuevo no afirma nada hasta clasificarlo.
 */

import type { InvoiceLastStampError } from "./entities";

export type StampErrorOrigin =
  | "sat"
  | "connection"
  | "service"
  | "app"
  | "plan"
  | "unknown";

type StampErrorCodes = {
  readonly code?: string | null;
  readonly pacCode?: string | null;
};

const ORIGIN_CODES: ReadonlyArray<
  readonly [Exclude<StampErrorOrigin, "unknown">, ReadonlySet<string>]
> = [
  // No se sabe si se timbró: va primero y basta con uno de los dos códigos.
  [
    "connection",
    new Set([
      "PAC_TRANSPORT_ERROR",
      "PAC_TIMEOUT",
      "TIMEOUT",
      "NETWORK_ERROR",
      "PAC_UNKNOWN_ERROR",
      "INVOICE_STAMP_UNCONFIRMED",
    ]),
  ],
  [
    "sat",
    new Set([
      "PAC_VALIDATION_ERROR",
      "PAC_CP108_RFC_INVALID",
      "PAC_CP132_UBICACION_RFC_INVALID",
      "INVALID_RFC_AT_STOP",
      "PAC_ISSUED_AT_OUT_OF_RANGE",
      "PAC_CERTIFICATE_NOT_CSD",
    ]),
  ],
  [
    "service",
    new Set([
      "PAC_CONFIG_ERROR",
      "PAC_AUTH_ERROR",
      "PAC_NOT_IMPLEMENTED",
      "CFDI_PRESTAMP_PREPARATION_FAILED",
      "INVOICE_STAMP_IN_PROGRESS",
      "INTERNAL_ERROR",
      "STAMP_PLAN_CHECK_FAILED",
      "DEMO_ENTITY_NOT_STAMPABLE",
    ]),
  ],
  // Lista cerrada: el API los lanza antes de enviar. Solo estos dicen «No se envió al SAT».
  [
    "app",
    new Set([
      "CP_ROUTE_VALIDATION_FAILED",
      "CP31_INVALID_NUMERIC_DATA",
      "CP31_STOP_RFC_PRESTAMP_FAILED",
      "CP31_FECHA_UBICACION_PRESTAMP_FAILED",
      "CP31_VEHICLE_PLATE_PRESTAMP_FAILED",
      "CP31_STOP_DOMICILIO_PRESTAMP_FAILED",
      "CP31_REMOLQUES_REQUIRED",
      "CP31_DRIVER_FIGURA_PRESTAMP_FAILED",
      "CP31_VEHICLE_INCOMPLETE",
      "CP31_PRESTAMP_PREPARATION_FAILED",
      "RECEIVER_GENERIC_RFC_FISCAL_MISMATCH",
      "RECEIVER_CLIENT_TYPE_UNRESOLVED",
      "PERSONA_MORAL_RETENTION_REQUIRED",
      "PERSONA_MORAL_RETENTION_INCOHERENT",
      "CSD_PASSWORD_NOT_CONFIGURED",
      "SPLIT_MULTIPLE_CARTA_PORTE_BEARERS",
      "SUBSTITUTION_ORIGINAL_UUID_MISSING",
      "INVOICE_PAYMENT_FORM_INVALID",
      "INVOICE_AMOUNTS_OUTDATED",
      "INVOICE_DISCOUNT_COVERS_LINE",
    ]),
  ],
  // HS-47: el plan no deja timbrar; tampoco se envió, y no hay dato que corregir.
  [
    "plan",
    new Set(["STAMP_QUOTA_EXCEEDED", "TRIAL_ENDED", "SUBSCRIPTION_INACTIVE"]),
  ],
];

/** Regla del SAT o del PAC, p. ej. `CP140` o `CFDI40143`. */
const SAT_RULE_CODE = /^(?:CFDI|CRP|CP)\d{3,5}$/;

function normalizeCode(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

export function resolveStampErrorOrigin({
  code,
  pacCode,
}: StampErrorCodes): StampErrorOrigin {
  const codes = [normalizeCode(code), normalizeCode(pacCode)];
  for (const [origin, known] of ORIGIN_CODES) {
    if (codes.some((value) => known.has(value))) return origin;
  }
  return codes.some((value) => SAT_RULE_CODE.test(value)) ? "sat" : "unknown";
}

/** El dato por corregir está en el viaje (Carta Porte), no en la factura. */
export function isTripDataStampError(error: StampErrorCodes): boolean {
  return (
    resolveStampErrorOrigin(error) === "app" &&
    /^CP(?:31)?_/.test(normalizeCode(error.code))
  );
}

/**
 * True when `lastStampError` refleja fallo de conexión/transporte con el PAC,
 * no una regla SAT que el operador deba corregir en el borrador.
 */
export function isStampTransportOrConnectionError(
  error: StampErrorCodes | null | undefined,
): boolean {
  return Boolean(error) && resolveStampErrorOrigin(error!) === "connection";
}

/** Hay un error que contar y no es de conexión: chip, panel y «Qué sigue». */
export function hasVisibleStampError(
  error: InvoiceLastStampError | null | undefined,
): error is InvoiceLastStampError {
  if (!error) return false;
  if (!(error.message || error.code || error.pacCode || error.hint)) {
    return false;
  }
  return !isStampTransportOrConnectionError(error);
}

/** Rechazo del SAT o del PAC, con envío. */
export function isSatRejectionStampError(
  error: InvoiceLastStampError | null | undefined,
): error is InvoiceLastStampError {
  return hasVisibleStampError(error) && resolveStampErrorOrigin(error) === "sat";
}

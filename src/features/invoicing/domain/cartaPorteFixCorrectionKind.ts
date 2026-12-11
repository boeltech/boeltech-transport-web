/**
 * A1-F2 H-3 — elige el modo del sheet fiscal ADR-0057 según el código del issue.
 * `address` es el `correctionKind` del sheet (plan: «domicilio»).
 */

const STOP_DOMICILIO_ISSUE_CODES = new Set([
  "CP31_STOP_DOMICILIO_INCOMPLETE",
  "CP31_POSTAL_CODE_NOT_IN_CATALOG",
  "CP31_POSTAL_CODE_CATALOG_MISMATCH",
]);

export type CartaPorteFixCorrectionKind = "rfc" | "address";

export function isStopDomicilioIssueCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return STOP_DOMICILIO_ISSUE_CODES.has(code);
}

/** Para `fix_stop_fiscal`: RFC vs domicilio/CP de parada. */
export function resolveCartaPorteFixCorrectionKind(
  code: string | null | undefined,
): CartaPorteFixCorrectionKind {
  return isStopDomicilioIssueCode(code) ? "address" : "rfc";
}

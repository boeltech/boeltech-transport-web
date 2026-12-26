/**
 * Corrección de un complemento de pago: se timbra el sustituto (relación 04) y
 * después se pide cancelar el original (motivo 01).
 * Vive en shared porque la leen finance (cobro) e invoicing (factura).
 */

const REP_CORRECTION_STATES = [
  "pending_stamp",
  "to_request",
  "in_process",
  "unconfirmed",
  "rejected",
  "expired",
  "review",
  "cancelled",
] as const;

export type RepCorrectionState = (typeof REP_CORRECTION_STATES)[number];

export interface RepCorrection {
  readonly id: string;
  readonly state: RepCorrectionState;
  readonly originalUuid: string;
  /** Nulo mientras el complemento nuevo no se ha timbrado. */
  readonly substituteUuid: string | null;
  readonly satMessage: string | null;
  readonly lastCheckedAt: string | null;
  /** Los tres permisos los decide el api; la web no los calcula. */
  readonly blocksNext: boolean;
  readonly canResend: boolean;
  readonly canCheckSat: boolean;
  readonly resendBlockCode: string | null;
  readonly resendAvailableAt: string | null;
  /** Sigue vigente y nadie ha aceptado sustituirlo. Ausente en respuestas anteriores. */
  readonly confirmationRequired?: boolean;
}

/** Respuesta de volver a pedir la cancelación y de consultar en el SAT. */
export interface RepCorrectionActionResult {
  readonly outcome: string;
  readonly message: string | null;
}

function text(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

/** Sin corrección, sin el campo (api anterior) o con un estado desconocido → null. */
export function mapRepCorrection(raw: unknown): RepCorrection | null {
  if (raw == null || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const state = REP_CORRECTION_STATES.find((item) => item === row.state);
  if (!state) return null;
  return {
    id: String(row.id ?? ""),
    state,
    originalUuid: String(row.original_uuid ?? ""),
    substituteUuid: text(row.substitute_uuid),
    satMessage: text(row.sat_message),
    lastCheckedAt: text(row.last_checked_at),
    blocksNext: row.blocks_next === true,
    canResend: row.can_resend === true,
    canCheckSat: row.can_check_sat === true,
    resendBlockCode: text(row.resend_block_code),
    resendAvailableAt: text(row.resend_available_at),
    confirmationRequired: row.confirmation_required === true,
  };
}

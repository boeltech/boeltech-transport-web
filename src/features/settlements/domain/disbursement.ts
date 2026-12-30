/**
 * Bloque `disbursement` de pagos y anticipos: el API decide quién puede
 * registrar cada registro; el web solo lo refleja.
 */
export type DisbursementBlockReason =
  | "missing_permission"
  | "maker_unknown"
  | "other_can_register"
  | "no_one_can_register"
  | "not_eligible";

export interface DisbursementBlock {
  readonly canAct: boolean;
  /** Si registra, queda marcado «Autorregistrado». */
  readonly selfAction: boolean;
  /** Un valor que el web no conoce se muestra con el texto general. */
  readonly reason: DisbursementBlockReason | (string & {}) | null;
}

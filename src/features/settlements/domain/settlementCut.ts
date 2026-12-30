/**
 * Efectos y avisos por operador del corte (`/settlements/pay-runs`).
 * Códigos alineados a API `policy/settlementCutEffects.ts` + PRD §H.
 */

import type { CompensationSalaryPeriod } from "./enums";

export type SettlementCutEffect = "includable" | "blocking" | "excluded";

export type SettlementCutWarningCode =
  | "no_payable_template"
  | "salary_period_mismatch"
  | "inactive_or_terminated"
  | "contractor_excluded"
  | "nothing_to_pay"
  | "template_change_in_period"
  | "open_advance"
  | "template_version_superseded"
  | "period_contained"
  | "zero_km_trips"
  | "period_partial_overlap"
  | "trip_in_active_settlement"
  | "missing_ack_no_rule"
  | "missing_ack_zero_km"
  | "missing_ack_zero_freight"
  | "deductions_exceed_capacity"
  | "reimbursement_payee_required"
  | "no_client_invoice"
  /** ST-1 · informativos: ni excluyen ni bloquean. */
  | "period_before_hire"
  | "period_prorated_hire";

export type SettlementCutSalaryPeriod = Exclude<
  CompensationSalaryPeriod,
  "none"
>;

export interface SettlementCutWarning {
  readonly code: SettlementCutWarningCode;
  readonly message: string;
}

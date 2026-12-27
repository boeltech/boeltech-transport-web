/**
 * Settlements Domain Enums
 * Clean Architecture - Domain Layer
 *
 * Enums and Value Types for Compensation, Advances and Settlements.
 */

// ============================================================================
// CALCULATION TYPES FOR COMPENSATION AGREEMENTS
// ============================================================================

export type CompensationCalculationType =
  | "fixed_per_trip"
  | "rate_per_km"
  | "percentage_of_freight"
  | "fixed_daily_rate"
  | "salary_only";

export const COMPENSATION_CALCULATION_TYPE_LABELS: Record<
  CompensationCalculationType,
  string
> = {
  fixed_per_trip: "Tarifa fija por viaje",
  rate_per_km: "Tarifa por kilómetro",
  percentage_of_freight: "Porcentaje del flete",
  fixed_daily_rate: "Tarifa diaria (ayudante/apoyo)",
  salary_only: "Solo sueldo base",
};

// ============================================================================
// COMPOSITE COMPENSATION AGREEMENT TYPES (ADR-0086)
// ============================================================================

export type TripRouteType = "local" | "long_haul" | "transfer";

export const TRIP_ROUTE_TYPE_LABELS: Record<TripRouteType, string> = {
  local: "Local",
  long_haul: "Foráneo",
  transfer: "Transfer / Patio",
};

export type CompensationSalaryPeriod = "weekly" | "biweekly" | "monthly" | "none";

export const COMPENSATION_SALARY_PERIOD_LABELS: Record<
  CompensationSalaryPeriod,
  string
> = {
  weekly: "Semanal",
  biweekly: "Quincenal",
  monthly: "Mensual",
  none: "Sin sueldo fijo",
};

export type AgreementCommissionType =
  | "rate_per_km"
  | "percentage_of_freight"
  | "fixed_per_trip"
  | "none";

export const AGREEMENT_COMMISSION_TYPE_LABELS: Record<
  AgreementCommissionType,
  string
> = {
  rate_per_km: "Tarifa por kilómetro",
  percentage_of_freight: "Porcentaje del flete",
  fixed_per_trip: "Monto fijo por viaje",
  none: "Sin pago por viaje",
};

// ============================================================================
// DRIVER ADVANCE ENUMS
// ============================================================================

export type AdvanceCategory =
  | "travel_advance"
  | "fuel"
  | "tolls"
  | "per_diem"
  | "cash_advance"
  | "emergency"
  | "loan"
  /** Saldo de un pago de más: nace al autorizar un ajuste, no se captura. */
  | "overpayment";

export const ADVANCE_CATEGORY_LABELS: Record<AdvanceCategory, string> = {
  travel_advance: "Anticipo de viaje",
  fuel: "Combustible",
  tolls: "Casetas / Peajes",
  per_diem: "Dieta (anticipo)",
  cash_advance: "Efectivo",
  emergency: "Emergencia en ruta",
  loan: "Préstamo a descontar",
  overpayment: "Pago de más",
};

/** Categorías que una persona puede capturar o usar en una regla de autorización. */
export type CapturableAdvanceCategory = Exclude<AdvanceCategory, "overpayment">;
export const ADVANCE_CATEGORY_OPTIONS = (
  Object.keys(ADVANCE_CATEGORY_LABELS) as AdvanceCategory[]
).filter((category): category is CapturableAdvanceCategory => category !== "overpayment");

export type MidTripPayoutPolicy =
  | "pay_full_to_each"
  | "split_by_assigned_km"
  | "equal_parts"
  | "pay_only_closer"
  | "pay_only_dispatcher";

export const MID_TRIP_PAYOUT_POLICIES = [
  "pay_full_to_each",
  "split_by_assigned_km",
  "equal_parts",
  "pay_only_closer",
  "pay_only_dispatcher",
] as const satisfies readonly MidTripPayoutPolicy[];

export const MID_TRIP_PAYOUT_POLICY_LABELS: Record<MidTripPayoutPolicy, string> = {
  pay_full_to_each: "Pago completo a cada uno",
  split_by_assigned_km: "Prorrateo por km asignados",
  equal_parts: "Partes iguales",
  pay_only_closer: "Solo quien cierra el viaje",
  pay_only_dispatcher: "Solo quien despacha",
};

export const DEFAULT_MID_TRIP_PAYOUT_POLICY: MidTripPayoutPolicy =
  "pay_full_to_each";

/** `""` / null / inválido → default (API o form no dejan el Select en «Seleccionar»). */
export function normalizeMidTripPayoutPolicy(
  value: unknown,
): MidTripPayoutPolicy {
  if (typeof value !== "string") return DEFAULT_MID_TRIP_PAYOUT_POLICY;
  const trimmed = value.trim();
  if (
    (MID_TRIP_PAYOUT_POLICIES as readonly string[]).includes(trimmed)
  ) {
    return trimmed as MidTripPayoutPolicy;
  }
  return DEFAULT_MID_TRIP_PAYOUT_POLICY;
}

/** D13 — VoBo por defecto desde el primer peso. */
export const DEFAULT_VOBO_THRESHOLD_MXN = 0;

export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  fuel: "Combustible",
  tolls: "Casetas / Peajes",
  driver_allowance: "Alimentos y viáticos",
  lodging: "Hospedaje",
  loading_unloading: "Maniobras de carga / descarga",
  parking: "Pensión / Estacionamiento",
  maintenance: "Mantenimiento menor",
  insurance: "Seguros",
  permits: "Permisos y trámites",
  other: "Otros gastos",
};

export type AdvanceStatus =
  | "draft"
  | "pending_approval"
  | "pending_disbursement"
  | "disbursed"
  | "partially_applied"
  | "fully_applied"
  | "rejected"
  | "cancelled";

export const ADVANCE_STATUS_LABELS: Record<AdvanceStatus, string> = {
  draft: "Borrador",
  pending_approval: "En autorización",
  pending_disbursement: "Autorizado (pendiente entrega)",
  disbursed: "Entregado (abierto)",
  partially_applied: "Parcialmente descontado",
  fully_applied: "Descontado al 100%",
  rejected: "Rechazado",
  cancelled: "Cancelado",
};

// ============================================================================
// SETTLEMENT STATUS ENUMS
// ============================================================================

export type SettlementStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "disbursed"
  | "rejected"
  | "cancelled";

export const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  draft: "Borrador",
  pending_approval: "En autorización",
  approved: "Autorizado",
  disbursed: "Pagado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
};

// ============================================================================
// SETTLEMENT ITEM TYPES
// ============================================================================

export type SettlementItemType =
  | "trip_commission"
  | "base_salary"
  | "approved_expense_reimbursement"
  | "advance_deduction"
  | "bonus"
  | "penalty_deduction"
  | "tax_deduction"
  | "adjustment";

export const SETTLEMENT_ITEM_TYPE_LABELS: Record<SettlementItemType, string> = {
  trip_commission: "Pago por viaje",
  base_salary: "Sueldo base",
  approved_expense_reimbursement: "Gastos y casetas reembolsables",
  advance_deduction: "Descuento de anticipo",
  bonus: "Bono / Incentivo",
  penalty_deduction: "Deducción / Penalización",
  tax_deduction: "Retención / Impuesto",
  adjustment: "Ajuste manual",
};

export type DisbursementMethod =
  | "bank_transfer"
  | "check"
  | "cash"
  | "electronic_wallet";

export const DISBURSEMENT_METHOD_LABELS: Record<DisbursementMethod, string> = {
  bank_transfer: "Transferencia bancaria (SPEI)",
  check: "Cheque",
  cash: "Efectivo",
  electronic_wallet: "Monedero / Tarjeta",
};

// ============================================================================
// OPERATOR PAYMENT READINESS (F3 / TEC §C.3)
// ============================================================================

/**
 * Badge primario; precedencia API:
 * template_not_payable > template_scheduled > no_template > dual_template >
 * no_clabe > version_superseded > ready.
 */
export type OperatorPaymentReadinessStatus =
  | "ready"
  | "no_template"
  | "template_not_payable"
  | "template_scheduled"
  | "dual_template"
  | "no_clabe"
  | "version_superseded";

export type OperatorPaymentAttentionReason = Exclude<
  OperatorPaymentReadinessStatus,
  "ready"
>;

export type OperatorPaymentAttentionFilter =
  | "all"
  | "needs_attention"
  | "ready";

/** Filtro aditivo C4 (`status=`) junto a `attention`. */
export type OperatorPaymentStatusFilter = "no_template" | "scheduled";

/**
 * Chip de la tira Operadores (artboard Asig-Operadores):
 * `all` / `needs_attention` → `attention`; `no_template` / `scheduled` → `status`.
 */
export type OperatorPaymentListChip =
  | "all"
  | "no_template"
  | "scheduled"
  | "needs_attention";

export const OPERATOR_PAYMENT_STATUS_LABELS: Record<
  OperatorPaymentReadinessStatus,
  string
> = {
  ready: "Listo",
  no_template: "Sin tarifa",
  template_not_payable: "No pagable",
  template_scheduled: "Cambio programado",
  dual_template: "Dos tarifas a la vez",
  no_clabe: "Sin CLABE",
  version_superseded: "Hay versión nueva",
};

export type OperatorTemplatePayability =
  | "active"
  | "superseded"
  | "draft"
  | "deactivated";

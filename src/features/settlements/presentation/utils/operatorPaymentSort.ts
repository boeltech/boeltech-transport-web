import type { OperatorPaymentReadiness } from "../../domain/entities";
import type { OperatorPaymentReadinessStatus } from "../../domain/enums";

/**
 * Bloqueantes primero (C5 + C):
 * No pagable → Programada → Sin tarifa → dual → Sin CLABE → reemplazada → listo.
 * El pendiente ordena tenga o no cambio programado.
 */
const STATUS_SORT_ORDER: Record<OperatorPaymentReadinessStatus, number> = {
  template_not_payable: 0,
  template_scheduled: 1,
  no_template: 2,
  dual_template: 3,
  no_clabe: 4,
  version_superseded: 5,
  ready: 6,
};

/** Al día pero con cambio programado: después de todo pendiente y antes de «Listo». */
const READY_WITH_CHANGE_ORDER = STATUS_SORT_ORDER.ready - 0.5;

function sortOrder(row: OperatorPaymentReadiness): number {
  if (row.status === "ready" && row.nextChange) return READY_WITH_CHANGE_ORDER;
  return STATUS_SORT_ORDER[row.status] ?? 99;
}

export function compareOperatorsByAttentionPriority(
  a: OperatorPaymentReadiness,
  b: OperatorPaymentReadiness,
): number {
  const byStatus = sortOrder(a) - sortOrder(b);
  if (byStatus !== 0) return byStatus;
  return a.fullName.localeCompare(b.fullName, "es");
}

export function sortOperatorsByAttentionPriority(
  rows: readonly OperatorPaymentReadiness[],
): OperatorPaymentReadiness[] {
  return [...rows].sort(compareOperatorsByAttentionPriority);
}

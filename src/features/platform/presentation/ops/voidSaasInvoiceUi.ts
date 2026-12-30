import type { SaasCfdiStatusView } from "@shared/saas-cfdi";
import type { VoidOnlyReasonCode } from "../../domain/entities";

/** Vistas FS8 que implican ingreso timbrado (sustitución / cancel SAT). */
export const STAMPED_INGRESO_VIEWS = new Set<SaasCfdiStatusView>([
  "invoiced_cash",
  "invoiced_credit",
  "credit_open",
]);

/** Umbral SAT aceptación cancelación (> $1,000 MXN). */
export const CANCEL_PENDING_THRESHOLD_CENTS = 100_000;

export function isStampedIngresoView(
  statusView: SaasCfdiStatusView | null | undefined,
): boolean {
  return statusView != null && STAMPED_INGRESO_VIEWS.has(statusView);
}

/** Tras anular se ofrece emitir de nuevo el mes, si el motivo no lo deja sin saldo. */
export function voidFollowsWithReissue(
  periodWasInvoiced: boolean,
  voidReasonCode: VoidOnlyReasonCode | undefined,
): boolean {
  return !periodWasInvoiced && voidReasonCode === "other";
}

export function voidReasonCodeLabel(
  code: VoidOnlyReasonCode,
  copy: { reasonCodes: Record<VoidOnlyReasonCode, string>; reasonNoBalanceSuffix: string },
): string {
  const base = copy.reasonCodes[code];
  return code === "service_not_provided" ? `${base}${copy.reasonNoBalanceSuffix}` : base;
}

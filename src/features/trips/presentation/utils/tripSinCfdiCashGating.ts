/**
 * UX-C0 / PRD D1 — cobro operativo Sin factura solo en cohorte viva.
 * Cancelado: sin CTA «Registrar cobro» (pérdida / historial).
 * L-4: draft tampoco (API solo acepta scheduled / in_progress / completed).
 */

import { TripStatus, type TripStatusType } from "@features/trips/domain";

const ALLOWED_STATUSES = new Set<TripStatusType>([
  TripStatus.SCHEDULED,
  TripStatus.IN_PROGRESS,
  TripStatus.COMPLETED,
]);

export function canShowSinCfdiRegisterCashCta(params: {
  cfdiEmissionIntent: string | null | undefined;
  status: TripStatusType;
}): boolean {
  return (
    params.cfdiEmissionIntent === "sin_cfdi_efectivo" &&
    ALLOWED_STATUSES.has(params.status)
  );
}

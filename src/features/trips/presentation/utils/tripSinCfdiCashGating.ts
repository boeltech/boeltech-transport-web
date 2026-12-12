/**
 * UX-C0 / PRD D1 — cobro operativo Sin factura solo en cohorte viva.
 * Cancelado: sin CTA «Registrar cobro» (pérdida / historial).
 */

import { TripStatus, type TripStatusType } from "@features/trips/domain";

export function canShowSinCfdiRegisterCashCta(params: {
  cfdiEmissionIntent: string | null | undefined;
  status: TripStatusType;
}): boolean {
  return (
    params.cfdiEmissionIntent === "sin_cfdi_efectivo" &&
    params.status !== TripStatus.CANCELLED
  );
}

/**
 * Textos de bloqueo del motor de edición, importables desde application.
 * Una sola redacción: presentation reexporta en `tripChangeCopy`.
 */

export const TRIP_CHANGE_BLOCKED_CODE = "TRIP_CHANGE_BLOCKED";

export const tripChangeBlockedCopy = {
  inProgress:
    "La factura se está timbrando. Espera unos segundos y vuelve a guardar.",
  unresponsiveOps:
    "Hay una factura sin confirmar. Pide a facturación que la consulte.",
  completedRoute:
    "La ruta de un viaje completado no se puede cambiar desde aquí.",
  generic: "Este cambio no está disponible ahora.",
} as const;

export type TripChangeBlockedToastInput = {
  reasonCode?: string | null;
  stampingState?: string | null;
  changeType?: string | null;
};

/**
 * Texto del toast cuando política, preview o 409 dicen `blocked`.
 * Colgado: texto operativo, sin ramificar por rol (el banner sí lo hace tras recargar).
 */
export function resolveTripChangeBlockedToastMessage(
  input: TripChangeBlockedToastInput,
): string {
  if (input.reasonCode === "INVOICE_STAMPING") {
    if (input.stampingState === "unresponsive") {
      return tripChangeBlockedCopy.unresponsiveOps;
    }
    return tripChangeBlockedCopy.inProgress;
  }
  if (
    input.reasonCode === "TRIP_STATUS_NOT_ALLOWED" &&
    (input.changeType === "route_replace" ||
      input.changeType === "route_replan" ||
      input.changeType === "schedule")
  ) {
    return tripChangeBlockedCopy.completedRoute;
  }
  return tripChangeBlockedCopy.generic;
}

export function isTripChangeBlockedError(error: unknown): boolean {
  if (error == null || typeof error !== "object" || !("code" in error)) {
    return false;
  }
  return String((error as { code?: unknown }).code) === TRIP_CHANGE_BLOCKED_CODE;
}

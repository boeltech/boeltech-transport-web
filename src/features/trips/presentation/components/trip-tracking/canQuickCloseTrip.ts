import {
  getOrderedStops,
  hasStopArrived,
  TripOperationalOutcome,
  TripStatus,
  type TripCargo,
  type TripOperationalOutcomeType,
  type TripStatusType,
  type TripStop,
} from "@features/trips/domain";

import { isDestinationStop } from "../trackingStopEligibility";
import {
  hasUnresolvedCargoAtStop,
  isStopVisitActive,
} from "../../utils/trackingCargoGating";

function findDestinationStop(stops: readonly TripStop[]): TripStop | undefined {
  const ordered = getOrderedStops(stops);
  for (let i = ordered.length - 1; i >= 0; i -= 1) {
    const stop = ordered[i];
    if (stop && isDestinationStop(stop)) return stop;
  }
  return undefined;
}

export type CanQuickCloseTripOptions = {
  originNoCargoPendingOutcome?: boolean;
  returnReplanRequired?: boolean;
};

/**
 * Elegibilidad UX para atajo «Completar viaje» (ADR-0088 / PD2).
 * Oculta cuando cargo gating bloquearía `trip_arrived` en destino con visita activa.
 * F3b: también oculta bajo desenlace origen / retorno pendiente.
 */
export function canQuickCloseTrip(
  tripStatus: TripStatusType,
  stops: readonly TripStop[],
  cargos: readonly TripCargo[] = [],
  operationalOutcome: TripOperationalOutcomeType = TripOperationalOutcome.STANDARD,
  options?: CanQuickCloseTripOptions,
): boolean {
  if (tripStatus !== TripStatus.IN_PROGRESS) return false;
  if (operationalOutcome === TripOperationalOutcome.FALSE_TRIP) return false;
  if (options?.originNoCargoPendingOutcome === true) return false;
  if (options?.returnReplanRequired === true) return false;

  const orderedStops = getOrderedStops(stops);
  const destination = findDestinationStop(orderedStops);
  if (destination && hasStopArrived(destination)) {
    if (isStopVisitActive(destination, tripStatus)) {
      if (hasUnresolvedCargoAtStop(destination, cargos, orderedStops)) {
        return false;
      }
    }
  }

  return true;
}

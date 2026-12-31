import { canDeclareFalseTrip as domainCanDeclareFalseTrip } from "@boeltech/cfdi-domain";

import type {
  CfdiEmissionIntent,
  TripCargo,
  TripOperationalOutcomeType,
  TripStatusType,
  TripStop,
} from "@features/trips/domain";

import { mapTripStopToGatingLike } from "../../utils/trackingCargoGating";

export type CanDeclareFalseTripUxInput = {
  tripStatus: TripStatusType;
  stops: readonly TripStop[];
  cargos?: readonly TripCargo[];
  /** ADR-0081 / T4-043: prorrateo `active`. */
  hasActiveRevenueSplit?: boolean;
  /** ADR-0096: `sin_cfdi_efectivo` → deny (mutex con falso). */
  cfdiEmissionIntent?: CfdiEmissionIntent;
  operationalOutcome?: TripOperationalOutcomeType;
};

/**
 * Adapter UX → `@boeltech/cfdi-domain` `canDeclareFalseTrip` (T-FALSE / PD11).
 * No reimplementa reglas; solo mapea Result → boolean para ocultar el CTA.
 */
export function canDeclareFalseTrip(input: CanDeclareFalseTripUxInput): boolean {
  return resolveFalseTripBlockCode(input) === null;
}

/** Misma regla, con el código del primer motivo que la impide (`null` = se puede). */
export function resolveFalseTripBlockCode(
  input: CanDeclareFalseTripUxInput,
): string | null {
  const result = domainCanDeclareFalseTrip({
    trip: { status: input.tripStatus },
    // Una llegada por revisar cuenta como llegada; la hoja pide resolverla antes.
    stops: input.stops.map(mapTripStopToGatingLike),
    cargos: input.cargos,
    hasActiveRevenueSplit: input.hasActiveRevenueSplit,
    cfdiEmissionIntent: input.cfdiEmissionIntent,
    operationalOutcome: input.operationalOutcome,
  });
  if (result.ok) return null;
  return result.error[0]?.code ?? "FALSE_TRIP_NOT_ALLOWED";
}

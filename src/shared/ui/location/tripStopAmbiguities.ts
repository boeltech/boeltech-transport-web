/**
 * Ambiguities that block tripStop put-ready / Usar (Opción A).
 * Soft (`neighborhood` | `locality`) stay on the value for Completar domicilio
 * but do not disable Usar.
 */

import type { AmbiguityField } from "@shared/geolocation/addressResolver";

const TRIP_STOP_HARD_AMBIGUITIES = new Set<AmbiguityField>([
  "state",
  "postalCode",
  "municipality",
]);

/** True when any hard SAT ambiguity remains (blocks Usar / put-ready). */
export function hasTripStopHardAmbiguity(
  ambiguities: readonly string[] | null | undefined,
): boolean {
  if (!ambiguities?.length) return false;
  return ambiguities.some((field) =>
    TRIP_STOP_HARD_AMBIGUITIES.has(field as AmbiguityField),
  );
}

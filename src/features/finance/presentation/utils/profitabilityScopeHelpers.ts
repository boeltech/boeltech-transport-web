import type {
  ProfitabilityScope,
  ProfitabilityTripsResponse,
} from "@features/finance/domain";
import { tripsUseOperationalBasis } from "./operationalMarginDisplay";

export function showsMarginForScope(scope: ProfitabilityScope): boolean {
  return (
    scope === "operational" ||
    scope === "with_in_progress" ||
    scope === "all"
  );
}

/**
 * Las tarjetas solo salen cuando el Resultado operativo no da esas cifras: alcances
 * Estimado y Cancelados, o base `trip_expenses` (sin Resultado).
 */
export function showsProfitabilityKpis(
  scope: ProfitabilityScope,
  trips?: ProfitabilityTripsResponse,
): boolean {
  if (!showsMarginForScope(scope)) return true;
  return trips != null && !tripsUseOperationalBasis(trips);
}

/** Viajes con pérdida del periodo, con la misma base que muestra la tabla. */
export function lossTripCount(trips?: ProfitabilityTripsResponse): number {
  const agg = trips?.aggregates;
  const operational = tripsUseOperationalBasis(trips)
    ? agg?.byOperationalProfitabilityStatus?.loss
    : undefined;
  return operational ?? agg?.byProfitabilityStatus?.loss ?? 0;
}

export function tripCountLabel(count: number): string {
  return `${count} viaje${count === 1 ? "" : "s"}`;
}

export type ProfitabilityAggregates = ProfitabilityTripsResponse["aggregates"];

import type { MarginAnalysisDimension } from "@features/finance/application";
import type {
  ProfitabilityTripItem,
  ProfitabilityTripsFilters,
} from "@features/finance/domain";

export const DETAIL_TRIPS_LIMIT = 100;

export interface ProfitabilityExpandContext {
  scope?: ProfitabilityTripsFilters["scope"];
  from?: string;
  to?: string;
  /** Solo viajes con pérdida al abrir el grupo (no cambia totales ni la tabla). */
  lossOnly?: boolean;
  /** Base operativa: ordena y filtra con el margen que se ve en la tabla. */
  operational?: boolean;
}

export function buildProfitabilityTripsFiltersForExpand(
  dimension: MarginAnalysisDimension,
  key: string,
  {
    scope,
    from,
    to,
    lossOnly = false,
    operational = false,
  }: ProfitabilityExpandContext = {},
): ProfitabilityTripsFilters | null {
  const base: ProfitabilityTripsFilters = {
    page: 1,
    limit: DETAIL_TRIPS_LIMIT,
    sortBy: operational ? "operationalMarginPct" : "grossMarginPct",
    sortOrder: lossOnly ? "asc" : "desc",
    // Los dos juegos: un API anterior solo entiende `profitabilityStatus`.
    profitabilityStatus: lossOnly ? ["loss"] : undefined,
    operationalProfitabilityStatus: lossOnly && operational ? ["loss"] : undefined,
    scope,
    from,
    to,
  };

  switch (dimension) {
    case "client":
      if (key === "unassigned") {
        return { ...base, clientUnassigned: true };
      }
      return { ...base, clientId: key };
    case "vehicle":
      return { ...base, vehicleId: key };
    case "driver":
      return { ...base, driverId: key };
    case "route": {
      const separator = " -> ";
      const splitAt = key.indexOf(separator);
      if (splitAt < 0) return null;
      return {
        ...base,
        routeKey: key,
        // Un API anterior ignora `routeKey` y filtra por origen y destino.
        origin: key.slice(0, splitAt),
        destination: key.slice(splitAt + separator.length),
      };
    }
    default:
      return null;
  }
}

export function filterTripsForExpandedGroup(
  dimension: MarginAnalysisDimension,
  key: string,
  trips: ProfitabilityTripItem[],
): ProfitabilityTripItem[] {
  if (dimension === "client" && key === "unassigned") {
    return trips.filter((trip) => !trip.clientName);
  }
  return trips;
}

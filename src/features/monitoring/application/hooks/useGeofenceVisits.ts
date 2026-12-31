import { useQuery } from "@tanstack/react-query";
import { monitoringQueryKeys, type GeofenceVisitsQuery } from "../../domain";
import { monitoringApi } from "../../infrastructure";

const REFRESH_MS = 60_000;

/** Se vuelve a consultar sola: «Sigue dentro» no debe quedarse vieja en pantalla. */
export function useGeofenceVisits(
  query: GeofenceVisitsQuery,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: monitoringQueryKeys.geofenceVisitsList(query),
    queryFn: () => monitoringApi.getGeofenceVisits(query),
    enabled: options?.enabled ?? true,
    refetchInterval: REFRESH_MS,
    staleTime: 15_000,
  });
}

/** Unidades y lugares de los filtros: todos, no solo los de la página cargada. */
export function useGeofenceVisitFilters(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: monitoringQueryKeys.geofenceVisitFilters(),
    queryFn: () => monitoringApi.getGeofenceVisitFilters(),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

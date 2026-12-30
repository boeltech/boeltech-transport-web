import { useQuery } from "@tanstack/react-query";
import { monitoringQueryKeys } from "../../domain";
import { monitoringApi } from "../../infrastructure";

const POLL_MS = 30_000;
/** Máximo que acepta la API por página. */
const PAGE_SIZE = 100;

/**
 * Alertas sin leer de toda la flota en una sola consulta, para decir el motivo en el mapa.
 * La unidad que no quepa en la página conserva su conteo desde las posiciones.
 */
export function useFleetUnreadAlerts(options: { enabled: boolean }) {
  return useQuery({
    queryKey: monitoringQueryKeys.alerts("fleet-unread"),
    queryFn: () =>
      monitoringApi.getAlerts({ unreadOnly: true, pageSize: PAGE_SIZE }),
    enabled: options.enabled,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: POLL_MS,
  });
}

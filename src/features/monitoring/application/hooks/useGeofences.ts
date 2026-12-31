import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  monitoringQueryKeys,
  type Geofence,
  type GeofencePayload,
  type GeofencesList,
  type GeofenceUpdatePayload,
} from "../../domain";
import { monitoringApi } from "../../infrastructure";

type MutationCallbacks<T> = {
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
};

export function useGeofences(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: monitoringQueryKeys.geofences(),
    queryFn: () => monitoringApi.getGeofences(),
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

/** La flota y las visitas traen el lugar de cada unidad: cambian junto con las geocercas. */
function invalidatePlaces(client: QueryClient): void {
  refreshList(client);
  void client.invalidateQueries({
    queryKey: monitoringQueryKeys.fleetPositions(),
  });
  void client.invalidateQueries({
    queryKey: monitoringQueryKeys.geofenceVisits(),
  });
}

/** También tras un rechazo: casi siempre es porque otra persona cambió la lista. */
function refreshList(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: monitoringQueryKeys.geofences() });
}

/**
 * Lo guardado entra a la lista de inmediato: la ficha que se abre después ya lo encuentra
 * y el botón no espera a que responda la flota.
 */
function patchList(
  client: QueryClient,
  geofenceId: string,
  saved: Geofence | null,
): void {
  client.setQueryData<GeofencesList>(
    monitoringQueryKeys.geofences(),
    (list) =>
      list && {
        ...list,
        geofences: [
          ...list.geofences.filter((g) => g.id !== geofenceId),
          ...(saved ? [saved] : []),
        ],
      },
  );
}

export function useCreateGeofence(
  callbacks?: MutationCallbacks<Geofence | null>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: GeofencePayload) =>
      monitoringApi.createGeofence(payload),
    onSuccess: (geofence) => {
      if (geofence) patchList(client, geofence.id, geofence);
      invalidatePlaces(client);
      callbacks?.onSuccess?.(geofence);
    },
    onError: (error) => {
      refreshList(client);
      callbacks?.onError?.(error);
    },
  });
}

export function useUpdateGeofence(
  geofenceId: string,
  callbacks?: MutationCallbacks<Geofence | null>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: GeofenceUpdatePayload) =>
      monitoringApi.updateGeofence(geofenceId, payload),
    onSuccess: (geofence) => {
      if (geofence) patchList(client, geofence.id, geofence);
      invalidatePlaces(client);
      callbacks?.onSuccess?.(geofence);
    },
    onError: (error) => {
      refreshList(client);
      callbacks?.onError?.(error);
    },
  });
}

export function useDeleteGeofence(callbacks?: MutationCallbacks<void>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (geofenceId: string) =>
      monitoringApi.deleteGeofence(geofenceId),
    onSuccess: (_, geofenceId) => {
      patchList(client, geofenceId, null);
      invalidatePlaces(client);
      callbacks?.onSuccess?.();
    },
    onError: (error) => {
      refreshList(client);
      callbacks?.onError?.(error);
    },
  });
}

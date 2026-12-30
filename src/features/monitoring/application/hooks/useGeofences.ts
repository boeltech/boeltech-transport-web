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

/** La flota trae el lugar de cada unidad: cambia junto con las geocercas. */
function invalidatePlaces(client: QueryClient): Promise<unknown> {
  return Promise.all([
    client.invalidateQueries({ queryKey: monitoringQueryKeys.geofences() }),
    client.invalidateQueries({
      queryKey: monitoringQueryKeys.fleetPositions(),
    }),
  ]);
}

export function useCreateGeofence(
  callbacks?: MutationCallbacks<Geofence | null>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: GeofencePayload) =>
      monitoringApi.createGeofence(payload),
    onSuccess: async (geofence) => {
      // Se espera la lista: la ficha que se abre después ya la encuentra.
      await invalidatePlaces(client);
      callbacks?.onSuccess?.(geofence);
    },
    onError: callbacks?.onError,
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
    onSuccess: async (geofence) => {
      await invalidatePlaces(client);
      callbacks?.onSuccess?.(geofence);
    },
    onError: callbacks?.onError,
  });
}

export function useDeleteGeofence(callbacks?: MutationCallbacks<void>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (geofenceId: string) =>
      monitoringApi.deleteGeofence(geofenceId),
    onSuccess: async () => {
      await invalidatePlaces(client);
      callbacks?.onSuccess?.();
    },
    onError: callbacks?.onError,
  });
}

import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { invalidateDashboardLiveQueries } from "@features/dashboard/application/invalidateDashboardLiveQueries";
import {
  tripQueryKeys,
  type CorrectStopTimeInput,
  type ResolveStopTimeReportAction,
  type SetStopAppointmentInput,
} from "@features/trips/domain";
import { trackingRepository } from "@features/trips/infrastructure";
import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";
import { isApiError } from "@shared/api/interceptors/error-handler";

import { refetchTripTrackingViews } from "./syncTripDetailFromTimeline";

/** La respuesta trae solo una parada: se vuelve a pedir el viaje y Seguimiento. */
async function refreshTripTimes(queryClient: QueryClient, tripId: string) {
  await refetchTripTrackingViews(queryClient, tripId);
  await queryClient.invalidateQueries({ queryKey: tripQueryKeys.lists() });
  await queryClient.invalidateQueries({
    queryKey: tripQueryKeys.opsDaySummary(),
    refetchType: "active",
  });
  invalidateDashboardLiveQueries(queryClient);
}

/** Otra persona pudo cambiarla: se piden los datos al día sin retrasar el aviso. */
function refreshAfterRejection(
  queryClient: QueryClient,
  tripId: string,
  error: Error,
) {
  if (isApiError(error) && error.status === 409) {
    void refetchTripTrackingViews(queryClient, tripId);
  }
}

export function useCorrectStopTime(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ stopId, ...input }: CorrectStopTimeInput & { stopId: string }) =>
      trackingRepository.correctStopTime(tripId, stopId, input),
    onSuccess: () => refreshTripTimes(queryClient, tripId),
    onError: (error) => refreshAfterRejection(queryClient, tripId, error),
  });
}

/** Cambia o quita solo la cita de una parada; no pasa por el motor de edición. */
export function useSetStopAppointment(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      stopId,
      ...input
    }: SetStopAppointmentInput & { stopId: string }) =>
      tripsApi.setStopAppointment(tripId, stopId, input),
    onSuccess: () => refreshTripTimes(queryClient, tripId),
    onError: (error) => refreshAfterRejection(queryClient, tripId, error),
  });
}

export function useResolveStopTimeReport(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      stopId: string;
      reportId: string;
      action: ResolveStopTimeReportAction;
    }) =>
      trackingRepository.resolveStopTimeReport(
        tripId,
        input.stopId,
        input.reportId,
        input.action,
      ),
    onSuccess: () => refreshTripTimes(queryClient, tripId),
    onError: (error) => refreshAfterRejection(queryClient, tripId, error),
  });
}

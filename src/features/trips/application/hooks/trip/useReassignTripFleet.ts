import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import {
  tripQueryKeys,
  type CreateTripWarning,
  type Trip,
  type TripChangeMutationMeta,
} from "@features/trips/domain";
import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";

import {
  invalidateAfterTripChange,
  tripChangeSnapshotFromTrip,
} from "./invalidateAfterTripChange";

export type ReassignTripFleetInput = {
  vehicleId?: string;
  driverId?: string;
  trailers?: Array<{ trailerId: string; position: 1 | 2 }>;
  internalStaff?: Array<{
    employeeId: string;
    internalRole: "secondary_driver" | "helper";
    isPaymentResponsible?: boolean;
    paymentNotes?: string | null;
  }>;
  allowExpiredDocs?: boolean;
  /** Política B: odómetro de la unidad entrante (solo con cambio de vehicleId). */
  startMileage?: number;
  meta?: TripChangeMutationMeta;
};

export type ReassignTripFleetResult = {
  trip: Trip;
  warnings?: CreateTripWarning[];
};

export function useReassignTripFleet(
  tripId: string,
  options?: UseMutationOptions<
    ReassignTripFleetResult,
    Error,
    ReassignTripFleetInput
  >,
) {
  const queryClient = useQueryClient();
  const {
    onSuccess: userOnSuccess,
    onError: userOnError,
    onSettled: userOnSettled,
    ...rest
  } = options ?? {};

  return useMutation({
    ...rest,
    retry: 0,
    mutationFn: ({ meta, ...data }: ReassignTripFleetInput) =>
      tripsApi.patchFleet(tripId, data, meta),
    onSuccess: async (result, variables, onMutateResult, context) => {
      const trip = result.trip;
      const before = tripChangeSnapshotFromTrip(
        queryClient.getQueryData<Trip>(tripQueryKeys.detail(tripId)),
      );
      queryClient.setQueryData<Trip>(tripQueryKeys.detail(tripId), (prev) => {
        if (!prev) return trip;
        return {
          ...prev,
          ...trip,
          requiresFiscalAttention:
            trip.requiresFiscalAttention ?? prev.requiresFiscalAttention,
        };
      });
      await queryClient.invalidateQueries({
        queryKey: tripQueryKeys.fleetSnapshot(tripId),
      });
      await invalidateAfterTripChange(queryClient, tripId, {
        before,
        after: tripChangeSnapshotFromTrip(trip),
      });
      await userOnSuccess?.(result, variables, onMutateResult, context);
    },
    onError: (error, variables, onMutateResult, context) => {
      userOnError?.(error, variables, onMutateResult, context);
    },
    onSettled: (data, error, variables, onMutateResult, context) => {
      userOnSettled?.(data, error, variables, onMutateResult, context);
    },
  });
}

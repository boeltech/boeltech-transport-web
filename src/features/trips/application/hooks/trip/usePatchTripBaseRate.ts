import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import {
  tripQueryKeys,
  type Trip,
  type TripChangeMutationMeta,
} from "@features/trips/domain";
import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";

import {
  invalidateAfterTripChange,
  tripChangeSnapshotFromTrip,
} from "./invalidateAfterTripChange";

export type PatchTripBaseRateVariables =
  | number
  | { baseRate: number; meta?: TripChangeMutationMeta };

function normalizeBaseRateVariables(
  variables: PatchTripBaseRateVariables,
): { baseRate: number; meta?: TripChangeMutationMeta } {
  if (typeof variables === "number") return { baseRate: variables };
  return variables;
}

export function usePatchTripBaseRate(
  tripId: string,
  options?: UseMutationOptions<Trip, Error, PatchTripBaseRateVariables>,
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
    mutationFn: (variables: PatchTripBaseRateVariables) => {
      const { baseRate, meta } = normalizeBaseRateVariables(variables);
      return tripsApi.patchBaseRate(tripId, baseRate, meta);
    },
    onSuccess: async (trip, variables, onMutateResult, context) => {
      const before = tripChangeSnapshotFromTrip(
        queryClient.getQueryData<Trip>(tripQueryKeys.detail(tripId)),
      );
      queryClient.setQueryData<Trip>(tripQueryKeys.detail(tripId), (previous) => {
        if (!previous) return trip;
        return {
          ...previous,
          ...trip,
          costs: trip.costs ?? previous.costs,
          requiresFiscalAttention:
            trip.requiresFiscalAttention ?? previous.requiresFiscalAttention,
        };
      });
      await invalidateAfterTripChange(queryClient, tripId, {
        before,
        after: tripChangeSnapshotFromTrip(trip),
        rateChanged: true,
      });
      await userOnSuccess?.(trip, variables, onMutateResult, context);
    },
    onError: (error, variables, onMutateResult, context) => {
      userOnError?.(error, variables, onMutateResult, context);
    },
    onSettled: (data, error, variables, onMutateResult, context) => {
      userOnSettled?.(data, error, variables, onMutateResult, context);
    },
  });
}

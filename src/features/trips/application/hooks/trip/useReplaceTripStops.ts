import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import {
  tripQueryKeys,
  type CreateStopInput,
  type Trip,
  type TripChangeMutationMeta,
} from "@features/trips/domain";
import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";

import {
  invalidateAfterTripChange,
  tripChangeSnapshotFromTrip,
} from "./invalidateAfterTripChange";

export type ReplaceTripStopsVariables =
  | CreateStopInput[]
  | { stops: CreateStopInput[]; meta?: TripChangeMutationMeta };

function normalizeReplaceVariables(variables: ReplaceTripStopsVariables): {
  stops: CreateStopInput[];
  meta?: TripChangeMutationMeta;
} {
  if (Array.isArray(variables)) return { stops: variables };
  return variables;
}

export function useReplaceTripStops(
  tripId: string,
  options?: UseMutationOptions<Trip, Error, ReplaceTripStopsVariables>,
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
    mutationFn: (variables: ReplaceTripStopsVariables) => {
      const { stops, meta } = normalizeReplaceVariables(variables);
      return tripsApi.replaceStops(tripId, stops, meta);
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
          stops: trip.stops ?? previous.stops,
        };
      });
      await invalidateAfterTripChange(queryClient, tripId, {
        before,
        after: tripChangeSnapshotFromTrip(trip),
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

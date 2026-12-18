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

export type AppendTripStopsVariables =
  | CreateStopInput[]
  | { stops: CreateStopInput[]; meta?: TripChangeMutationMeta };

function normalizeAppendVariables(variables: AppendTripStopsVariables): {
  stops: CreateStopInput[];
  meta?: TripChangeMutationMeta;
} {
  if (Array.isArray(variables)) return { stops: variables };
  return variables;
}

/**
 * ADR-0093 — append-only mid-trip.
 * @deprecated E1 — path de producto mid-trip = {@link useReplanTripStops}.
 * No invocar desde Tab Ruta.
 */
export function useAppendTripStops(
  tripId: string,
  options?: UseMutationOptions<Trip, Error, AppendTripStopsVariables>,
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
    mutationFn: (variables: AppendTripStopsVariables) => {
      const { stops, meta } = normalizeAppendVariables(variables);
      return tripsApi.appendStops(tripId, stops, meta);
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
          requiresFiscalAttention:
            trip.requiresFiscalAttention ?? previous.requiresFiscalAttention,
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

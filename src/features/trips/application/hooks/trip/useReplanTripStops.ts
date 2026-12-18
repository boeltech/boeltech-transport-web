import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";

import {
  tripQueryKeys,
  type ReplanPendingStopInput,
  type TrackingTimeline,
  type Trip,
  type TripChangeMutationMeta,
} from "@features/trips/domain";

import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";

import {
  invalidateAfterTripChange,
  tripChangeSnapshotFromTrip,
} from "./invalidateAfterTripChange";

export type { ReplanPendingStopInput };

export type ReplanTripStopsVariables =
  | ReplanPendingStopInput[]
  | { pendingStops: ReplanPendingStopInput[]; meta?: TripChangeMutationMeta };

function normalizeReplanVariables(variables: ReplanTripStopsVariables): {
  pendingStops: ReplanPendingStopInput[];
  meta?: TripChangeMutationMeta;
} {
  if (Array.isArray(variables)) return { pendingStops: variables };
  return variables;
}

/** ADR-0093 E1 — PUT …/stops:replan (pending insert/modify/delete/reorder). */
export function useReplanTripStops(
  tripId: string,
  options?: UseMutationOptions<Trip, Error, ReplanTripStopsVariables>,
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
    mutationFn: (variables: ReplanTripStopsVariables) => {
      const { pendingStops, meta } = normalizeReplanVariables(variables);
      return tripsApi.replanStops(tripId, pendingStops, meta);
    },
    onSuccess: async (data, variables, context, mutation) => {
      const before = tripChangeSnapshotFromTrip(
        queryClient.getQueryData<Trip>(tripQueryKeys.detail(tripId)),
      );
      queryClient.setQueryData<Trip>(tripQueryKeys.detail(tripId), (previous) => {
        if (!previous) return data;
        return {
          ...previous,
          ...data,
          stops: data.stops ?? previous.stops,
          requiresFiscalAttention:
            data.requiresFiscalAttention ?? previous.requiresFiscalAttention,
        };
      });
      // Tab Ruta lee timeline.stops cuando status coincide — parchear antes del refetch.
      if (data.stops) {
        queryClient.setQueryData<TrackingTimeline>(
          tripQueryKeys.timeline(tripId),
          (previous) => {
            if (!previous) return previous;
            return { ...previous, stops: data.stops! };
          },
        );
      }
      await invalidateAfterTripChange(queryClient, tripId, {
        before,
        after: tripChangeSnapshotFromTrip(data),
      });
      await userOnSuccess?.(data, variables, context, mutation);
    },
    onError: (error, variables, context, mutation) => {
      userOnError?.(error, variables, context, mutation);
    },
    onSettled: (data, error, variables, context, mutation) => {
      userOnSettled?.(data, error, variables, context, mutation);
    },
  });
}

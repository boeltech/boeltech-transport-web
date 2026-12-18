import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import {
  tripQueryKeys,
  type Trip,
  type UpdateTripInput,
} from "@features/trips/domain";
import { createUpdateTripUseCase } from "@features/trips/application";
import { tripRepository } from "@features/trips/infrastructure";
import {
  invalidateAfterTripChange,
  tripChangeSnapshotFromTrip,
} from "./invalidateAfterTripChange";

/**
 * Merge nested vehicle/driver after PUT.
 * Keep previous only when the root id is unchanged; otherwise drop stale nested labels.
 */
function mergeAssignmentRelation<T extends { id: string }>(
  previousRelation: T | undefined,
  updatedRelation: T | undefined,
  previousId: string | undefined,
  updatedId: string | undefined,
): T | undefined {
  if (updatedRelation) return updatedRelation;
  if (updatedId !== undefined && updatedId !== previousId) return undefined;
  return previousRelation;
}

/**
 * Merge de detalle tras PUT.
 * El API suele devolver payload plano sin relaciones; si el body reemplazó `stops`
 * (wizard estructural), no conservar stops/cargos/expenses previos (IDs stale).
 */
export function mergeTripDetailAfterUpdate(
  previous: Trip | undefined,
  updated: Trip,
  options?: { structuralReplace?: boolean },
): Trip {
  if (!previous) return updated;

  const structuralReplace = options?.structuralReplace === true;

  return {
    ...previous,
    ...updated,
    vehicle: mergeAssignmentRelation(
      previous.vehicle,
      updated.vehicle,
      previous.vehicleId ?? previous.vehicle?.id,
      updated.vehicleId ?? updated.vehicle?.id,
    ),
    driver: mergeAssignmentRelation(
      previous.driver,
      updated.driver,
      previous.driverId ?? previous.driver?.id,
      updated.driverId ?? updated.driver?.id,
    ),
    client: updated.client ?? previous.client,
    trailers:
      updated.trailers !== undefined ? updated.trailers : previous.trailers,
    internalStaff:
      updated.internalStaff !== undefined
        ? updated.internalStaff
        : previous.internalStaff,
    stops: structuralReplace
      ? updated.stops
      : (updated.stops ?? previous.stops),
    cargos: structuralReplace
      ? updated.cargos
      : (updated.cargos ?? previous.cargos),
    expenses: structuralReplace
      ? updated.expenses
      : (updated.expenses ?? previous.expenses),
    statusHistory: updated.statusHistory ?? previous.statusHistory,
    profitability: updated.profitability ?? previous.profitability,
  };
}

/**
 * Hook para actualizar viaje.
 * Cache: merge en detalle + invalidación de detail (cubre cargos) y listados.
 * Necesario porque PUT no anida stops/cargos y staleTime del detail es ~5 min.
 */
export function useUpdateTrip(
  options?: UseMutationOptions<
    Trip,
    Error,
    { id: string; data: UpdateTripInput }
  >,
) {
  const queryClient = useQueryClient();
  const updateTripUseCase = createUpdateTripUseCase(tripRepository);
  const {
    onSuccess: onSuccessExternal,
    onError: onErrorExternal,
    onSettled: onSettledExternal,
    ...restOptions
  } = options ?? {};

  return useMutation({
    mutationFn: async ({ id, data }) => {
      const result = await updateTripUseCase.execute(id, data);
      if (!result.success) {
        const error = Object.assign(new Error(result.error.message), {
          code: result.error.code,
          details: result.error.details,
          originalMessage: result.error.originalMessage,
        });
        // QueryProvider reintenta mutaciones sin status HTTP. Copiar solo un
        // estado real (>= 400); 0 es sin respuesta y debe conservar el reintento.
        if (
          typeof result.error.statusCode === "number" &&
          result.error.statusCode >= 400
        ) {
          Object.assign(error, { status: result.error.statusCode });
        }
        throw error;
      }
      return result.data;
    },
    onSuccess: async (updatedTrip, variables, onMutateResult, context) => {
      const { id, data } = variables;
      const structuralReplace = data.stops !== undefined;
      const previous = queryClient.getQueryData<Trip>(tripQueryKeys.detail(id));
      const before = tripChangeSnapshotFromTrip(previous);

      queryClient.setQueryData<Trip>(tripQueryKeys.detail(id), (prev) =>
        mergeTripDetailAfterUpdate(prev, updatedTrip, { structuralReplace }),
      );
      if (data.stops !== undefined) {
        await queryClient.invalidateQueries({
          queryKey: tripQueryKeys.timeline(id),
        });
      }
      await invalidateAfterTripChange(queryClient, id, {
        before,
        after: tripChangeSnapshotFromTrip(updatedTrip),
        rateChanged: data.baseRate !== undefined,
      });

      await onSuccessExternal?.(updatedTrip, variables, onMutateResult, context);
    },
    onError: async (error, variables, onMutateResult, context) => {
      await onErrorExternal?.(error, variables, onMutateResult, context);
    },
    onSettled: async (data, error, variables, onMutateResult, context) => {
      await onSettledExternal?.(data, error, variables, onMutateResult, context);
    },
    ...restOptions,
  });
}

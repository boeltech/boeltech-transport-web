import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { invoiceQueryKeys } from "@features/invoicing/domain";
import {
  tripQueryKeys,
  type PatchTripStopFiscalPayload,
  type PatchTripStopFiscalResult,
} from "@features/trips/domain";
import { tripStopFiscalApi } from "@features/trips/infrastructure/tripStopFiscalApi";

export function usePatchStopFiscal(
  tripId: string,
  stopId: string,
  options?: Omit<
    UseMutationOptions<
      PatchTripStopFiscalResult,
      Error,
      PatchTripStopFiscalPayload
    >,
    "mutationFn"
  >,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: PatchTripStopFiscalPayload) =>
      tripStopFiscalApi.patch(tripId, stopId, payload),
    ...options,
    ...SEND_ONCE,
    onSuccess: (data, variables, context, mutation) => {
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.detail(tripId) });
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.stops(tripId) });
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: [...tripQueryKeys.all, "invoiceable-summary"],
        refetchType: "active",
      });
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      options?.onSuccess?.(data, variables, context, mutation);
    },
  });
}

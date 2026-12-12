import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { invalidateCartaPorteReadinessQueries } from "@features/invoicing/application";
import { invoiceQueryKeys } from "@features/invoicing/domain";
import {
  tripQueryKeys,
  type PatchTripCargoFiscalPayload,
  type PatchTripCargoFiscalResult,
} from "@features/trips/domain";
import { tripCargoFiscalApi } from "@features/trips/infrastructure/tripCargoFiscalApi";

export function usePatchCargoFiscal(
  tripId: string,
  cargoId: string,
  options?: Omit<
    UseMutationOptions<
      PatchTripCargoFiscalResult,
      Error,
      PatchTripCargoFiscalPayload
    >,
    "mutationFn"
  >,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: PatchTripCargoFiscalPayload) =>
      tripCargoFiscalApi.patch(tripId, cargoId, payload),
    ...options,
    onSuccess: (data, variables, context, mutation) => {
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.detail(tripId) });
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.cargos(tripId) });
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.stops(tripId) });
      queryClient.invalidateQueries({ queryKey: tripQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: tripQueryKeys.statusHistory(tripId),
      });
      queryClient.invalidateQueries({
        queryKey: tripQueryKeys.linkedInvoices(tripId),
      });
      void queryClient.invalidateQueries({
        queryKey: [...tripQueryKeys.all, "invoiceable-summary"],
        refetchType: "active",
      });
      invalidateCartaPorteReadinessQueries(queryClient, "active");
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      options?.onSuccess?.(data, variables, context, mutation);
    },
  });
}

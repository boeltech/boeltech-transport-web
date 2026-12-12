import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { invalidateCartaPorteReadinessQueries } from "@features/invoicing/application";
import { invoiceQueryKeys } from "@features/invoicing/domain";
import {
  tripQueryKeys,
  type PatchTripAmountFiscalPayload,
  type PatchTripAmountFiscalResult,
} from "@features/trips/domain";
import { tripCargoFiscalApi } from "@features/trips/infrastructure/tripCargoFiscalApi";

export function usePatchAmountFiscal(
  tripId: string,
  options?: Omit<
    UseMutationOptions<
      PatchTripAmountFiscalResult,
      Error,
      PatchTripAmountFiscalPayload
    >,
    "mutationFn"
  >,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: PatchTripAmountFiscalPayload) =>
      tripCargoFiscalApi.patchAmount(tripId, payload),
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
      queryClient.invalidateQueries({
        queryKey: tripQueryKeys.profitability(tripId),
      });
      void queryClient.invalidateQueries({
        queryKey: [...tripQueryKeys.all, "invoiceable-summary"],
        refetchType: "active",
      });
      invalidateCartaPorteReadinessQueries(queryClient, "active");
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      if (data.draft?.id) {
        queryClient.invalidateQueries({
          queryKey: invoiceQueryKeys.detail(data.draft.id),
        });
      }
      options?.onSuccess?.(data, variables, context, mutation);
    },
  });
}

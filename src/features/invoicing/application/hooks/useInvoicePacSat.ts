/**
 * F0 D.2 — consult-pac / sat-status / cancellation-receipt (F3).
 */

import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { invoicingApi } from "@features/invoicing/infrastructure";
import {
  invoiceQueryKeys,
  type ConsultPacResult,
  type SatStatusResult,
  type CancellationReceipt,
} from "@features/invoicing/domain";
import { financeQueryKeys } from "@features/finance/domain";
import { tripQueryKeys } from "@features/trips/application/tripsQueryKeys";
import { invalidateInvoiceTripSurface } from "./useInvoices";

async function invalidateInvoiceDetail(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
): Promise<void> {
  queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.detail(id) });
  queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.lists() });
  queryClient.invalidateQueries({ queryKey: financeQueryKeys.all });
}

export function useConsultPac(
  options?: Omit<
    UseMutationOptions<ConsultPacResult, Error, string>,
    "mutationFn"
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => invoicingApi.consultPac(id),
    ...options,
    onSuccess: async (data, variables, context, mutation) => {
      queryClient.setQueryData(
        invoiceQueryKeys.detail(variables),
        data.invoice,
      );
      await invalidateInvoiceDetail(queryClient, variables);
      queryClient.invalidateQueries({
        queryKey: invoiceQueryKeys.dispatchDocuments(),
      });
      // Recuperar el timbre o volver a borrador cambia la factura del viaje:
      // sin viajes ligados conocidos se invalida todo `trips`.
      const tripIds = [
        ...new Set(data.invoice.trips.map((trip) => trip.tripId).filter(Boolean)),
      ];
      if (tripIds.length > 0) {
        await invalidateInvoiceTripSurface(queryClient, tripIds);
      } else {
        queryClient.invalidateQueries({ queryKey: tripQueryKeys.all });
      }
      options?.onSuccess?.(data, variables, context, mutation);
    },
  });
}

export function useConsultSatStatus(
  options?: Omit<
    UseMutationOptions<SatStatusResult, Error, string>,
    "mutationFn"
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => invoicingApi.consultSatStatus(id),
    ...options,
    onSuccess: async (data, variables, context, mutation) => {
      queryClient.setQueryData(
        invoiceQueryKeys.detail(variables),
        data.invoice,
      );
      await invalidateInvoiceDetail(queryClient, variables);
      options?.onSuccess?.(data, variables, context, mutation);
    },
  });
}

export function useDownloadCancellationReceipt(
  options?: Omit<
    UseMutationOptions<CancellationReceipt, Error, string>,
    "mutationFn"
  >,
) {
  return useMutation({
    mutationFn: (id: string) => invoicingApi.getCancellationReceipt(id),
    ...options,
  });
}

/** Descarga el acuse (blob) a disco del operador. */
export function downloadCancellationReceiptFile(
  receipt: CancellationReceipt,
): void {
  const binary = atob(receipt.contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: receipt.contentType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = receipt.filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

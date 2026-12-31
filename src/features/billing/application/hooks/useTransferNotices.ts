import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { usePermissions } from "@shared/permissions";
import {
  billingQueryKeys,
  type BillingArrears,
  type BillingTransferNotice,
} from "../../domain/entities";
import { billingApi } from "../../infrastructure/billingApi";
import { useBillingQueryEnabled } from "./useBilling";

/**
 * Avisos de transferencia sin resolver, con su detalle.
 * Solo administrador y contador. Si falla o la API no tiene la ruta, la pantalla
 * no lo dice: el estado de cada cargo llega en GET /billing/arrears.
 * Mismo `staleTime` que atrasos, para que se actualicen juntos al volver a la pestaña.
 */
export const useTransferNotices = (options?: { enabled?: boolean }) => {
  const { hasPermission } = usePermissions();
  const enabled =
    useBillingQueryEnabled() &&
    hasPermission("billing_transfer_notices", "read") &&
    (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.transferNotices(),
    queryFn: () => billingApi.getTransferNotices(),
    staleTime: 60_000,
    enabled,
  });
};

async function refreshCharges(
  queryClient: QueryClient,
): Promise<BillingArrears | undefined> {
  await Promise.all(
    [
      billingQueryKeys.transferNotices(),
      billingQueryKeys.arrears(),
      billingQueryKeys.saasInvoices(),
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
  return queryClient.getQueryData<BillingArrears>(billingQueryKeys.arrears());
}

/** Vuelve a leer avisos, atrasos y cargos. Entrega los atrasos ya leídos. */
export const useRefreshTransferCharges = () => {
  const queryClient = useQueryClient();
  return useCallback(() => refreshCharges(queryClient), [queryClient]);
};

/**
 * Marca los cargos con lo que respondió la API antes de volver a leer: si la
 * lectura falla, la pantalla no vuelve a pedir un pago que ya se avisó.
 */
function applyNotice(queryClient: QueryClient, notice: BillingTransferNotice) {
  const ids = new Set(notice.items.map((item) => item.id));
  queryClient.setQueryData<BillingArrears>(
    billingQueryKeys.arrears(),
    (current) =>
      current && {
        ...current,
        invoices: current.invoices.map((invoice) => {
          if (ids.has(invoice.id)) {
            return {
              ...invoice,
              transferNotice: { id: notice.id, status: notice.status },
            };
          }
          return invoice.transferNotice?.id === notice.id
            ? { ...invoice, transferNotice: null }
            : invoice;
        }),
      },
  );
}

function useSendNotice<TInput>(
  send: (input: TInput) => Promise<BillingTransferNotice | null>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn: send,
    /** La hoja se cierra cuando la página ya muestra el resultado. */
    onSuccess: async (notice) => {
      if (notice) {
        await queryClient.cancelQueries({
          queryKey: billingQueryKeys.arrears(),
        });
        applyNotice(queryClient, notice);
      }
      await refreshCharges(queryClient);
    },
  });
}

export const useCreateTransferNotice = () =>
  useSendNotice(billingApi.createTransferNotice);

export const useCorrectTransferNotice = () =>
  useSendNotice(billingApi.correctTransferNotice);

export const useWithdrawTransferNotice = () => {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn: billingApi.withdrawTransferNotice,
    onSuccess: () => refreshCharges(queryClient),
  });
};

export const useDownloadTransferReceipt = () =>
  useMutation({
    ...SEND_ONCE,
    mutationFn: billingApi.downloadTransferReceipt,
  });

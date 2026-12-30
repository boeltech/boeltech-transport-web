import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { billingQueryKeys } from "../../domain/entities";
import {
  applyConsultResult,
  mergePendingStamps,
  type PendingStampBoard,
  type PendingStampRow,
} from "../../domain/pendingStamps";
import { billingApi } from "../../infrastructure/billingApi";

/** API anterior a HS-47, o empresa sin suscripción registrada: no hay nada que ofrecer. */
function isPendingStampsUnavailable(error: unknown): boolean {
  return isApiError(error) && (error.status === 402 || error.status === 404);
}

/**
 * Facturas sin respuesta de una empresa sin plan. Los resultados viven en la caché de la
 * consulta y se van con la página (`gcTime: 0`).
 */
export function usePendingStamps() {
  const queryClient = useQueryClient();
  const queryKey = billingQueryKeys.pendingStamps();

  const readRows = () =>
    queryClient.getQueryData<PendingStampBoard>(queryKey)?.rows ?? [];

  const query = useQuery({
    queryKey,
    queryFn: async (): Promise<PendingStampBoard> => {
      const list = await billingApi.listPendingStamps();
      return {
        rows: mergePendingStamps(readRows(), list, Date.now()),
        listFailed: false,
      };
    },
    gcTime: 0,
    staleTime: 0,
    retry: false,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const updateRow = (
    id: string,
    update: (row: PendingStampRow) => PendingStampRow,
  ) => {
    queryClient.setQueryData<PendingStampBoard>(
      queryKey,
      (board) =>
        board && {
          ...board,
          rows: board.rows.map((row) => (row.id === id ? update(row) : row)),
        },
    );
  };

  const { mutate } = useMutation({
    mutationFn: (id: string) => billingApi.consultPendingStamp(id),
    ...SEND_ONCE,
    onSuccess: (result, id) => {
      updateRow(id, (row) => applyConsultResult(row, result, Date.now()));
    },
    /** El timbre pudo guardarse antes del error: se relee la lista antes de afirmar algo. */
    onError: async (_error, id) => {
      if (!queryClient.getQueryData(queryKey)) return;
      try {
        const list = await billingApi.listPendingStamps();
        updateRow(id, (row) => ({ ...row, consulting: false }));
        queryClient.setQueryData<PendingStampBoard>(
          queryKey,
          (board) =>
            board && {
              rows: mergePendingStamps(board.rows, list, Date.now()).map(
                (row) =>
                  row.id === id && row.state === "unconfirmed"
                    ? { ...row, consultFailed: true }
                    : row,
              ),
              listFailed: false,
            },
        );
      } catch {
        updateRow(id, (row) => ({ ...row, consulting: false }));
        queryClient.setQueryData<PendingStampBoard>(
          queryKey,
          (board) => board && { ...board, listFailed: true },
        );
      }
    },
  });

  const consult = (id: string) => {
    const row = readRows().find((item) => item.id === id);
    if (!row || row.consulting) return;
    updateRow(id, (current) => ({ ...current, consulting: true }));
    mutate(id);
  };

  const unavailable = !query.data && isPendingStampsUnavailable(query.error);
  const retryingFirstLoad = query.isPending && query.errorUpdateCount > 0;

  return {
    rows: query.data?.rows ?? [],
    listFailed:
      !unavailable &&
      (query.isError || retryingFirstLoad || query.data?.listFailed === true),
    /** Reloj de la última respuesta: evita contar la espera con una hora anterior. */
    updatedAt: query.dataUpdatedAt,
    isRetrying: query.isFetching,
    retry: () => void query.refetch(),
    consult,
  };
}

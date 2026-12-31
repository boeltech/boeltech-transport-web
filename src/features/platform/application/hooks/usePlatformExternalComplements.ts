import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import {
  externalComplementQueryKeys,
  type CaptureExternalFolioPayload,
  type ExternalComplementDetail,
  type VoidExternalFolioPayload,
} from "../../domain/externalComplements";
import { platformExternalComplementsApi } from "../../infrastructure/platformExternalComplementsApi";
import { refreshCharges } from "./refreshCharges";

export const useExternalComplement = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: externalComplementQueryKeys.detail(id),
    queryFn: () => platformExternalComplementsApi.get(id),
    enabled,
    staleTime: 0,
    retry: false,
  });

/** Cómo está el complemento ahora, sin pasar por la caché. */
export const readExternalComplement = (id: string) => platformExternalComplementsApi.get(id);

/** Guarda lo que respondió la API y refresca lo que cuenta el mismo pendiente, también si falla. */
function useFolioMutation<T extends { complementId: string }>(
  mutationFn: (payload: T) => Promise<ExternalComplementDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn,
    onSuccess: (detail, { complementId }) =>
      queryClient.setQueryData(externalComplementQueryKeys.detail(complementId), detail),
    onSettled: () => refreshCharges(queryClient),
  });
}

export const useCaptureExternalFolio = () =>
  useFolioMutation((payload: CaptureExternalFolioPayload) => platformExternalComplementsApi.captureFolio(payload));

/** Cómo está en el SAT el del sistema, antes de capturar el hecho a mano. */
export const useCheckExternalComplementSat = () => {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn: (complementId: string) => platformExternalComplementsApi.checkSat(complementId),
    onSuccess: ({ detail, sat }, complementId) => {
      queryClient.setQueryData(externalComplementQueryKeys.detail(complementId), detail);
      // Cancelado, el pendiente cambia en las demás pantallas.
      if (sat === "cancelled") refreshCharges(queryClient);
    },
  });
};

export const useVoidExternalFolio = () =>
  useFolioMutation((payload: VoidExternalFolioPayload) => platformExternalComplementsApi.voidFolio(payload));

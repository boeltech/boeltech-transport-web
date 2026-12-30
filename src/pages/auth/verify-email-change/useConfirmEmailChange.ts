import { useQuery } from "@tanstack/react-query";
import { authApi, tokenStorage } from "@features/auth/infrastructure";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { mapBackendError } from "@shared/utils/errorMapper";
import { linkFailure } from "../authFunnelErrors";

export const confirmEmailChangeQueryKey = (token: string) =>
  ["auth", "confirm-email-change", token] as const;

/**
 * Cambia el correo solo al pedirlo: el enlace es de un uso y cierra todas las
 * sesiones. Es una consulta apagada y no una mutación para que dos clics
 * compartan el envío y, al volver atrás, siga el resultado.
 */
export function useConfirmEmailChange(token: string) {
  const query = useQuery({
    queryKey: confirmEmailChangeQueryKey(token),
    queryFn: async () => {
      const result = await authApi.confirmEmailChange(token);
      // Confirm revoca todas las sesiones; limpia tokens locales (no
      // removeQueries(['auth']) aquí: borraría esta misma query).
      tokenStorage.clear();
      return result;
    },
    enabled: false,
    gcTime: Infinity,
    ...SEND_ONCE,
  });
  const { error } = query;

  return {
    confirm: () => void query.refetch(),
    isSending: query.isFetching,
    newEmail: query.data?.email,
    failure: error ? linkFailure(error) : null,
    isEmailTaken: !!error && mapBackendError(error).code === "EMAIL_EXISTS",
    /** Fallas hasta ahora: cada una se anuncia. */
    attempt: query.errorUpdateCount,
  };
}

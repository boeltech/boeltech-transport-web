/**
 * Revisa un enlace de correo al abrirlo. Sin red falla en lugar de quedar en
 * pausa, y al reintentar la persona sigue viendo la misma pantalla.
 */
import { useState } from "react";
import { useQuery, type QueryKey } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { mapBackendError } from "@shared/utils/errorMapper";
import { linkFailure } from "./authFunnelErrors";

export function useLinkCheck<T>(options: {
  queryKey: QueryKey;
  queryFn: () => Promise<T>;
  /** Falso si al enlace le falta el token. */
  enabled: boolean;
  gcTime: number;
}) {
  const query = useQuery({
    ...options,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    ...SEND_ONCE,
  });

  // React Query olvida la falla al reintentar.
  const [retried, setRetried] = useState<unknown>(null);
  const isRetrying = query.isPending && retried !== null;
  const error = query.error ?? (isRetrying ? retried : null);

  return {
    data: query.data,
    failure: error ? linkFailure(error) : null,
    code: error ? mapBackendError(error).code : null,
    retry: () => {
      setRetried(query.error);
      void query.refetch();
    },
    isRetrying,
    /** Ya se reintentó y volvió a fallar. */
    retryFailed: query.isError && retried !== null,
  };
}

export type LinkCheck = Pick<
  ReturnType<typeof useLinkCheck>,
  "failure" | "retry" | "isRetrying" | "retryFailed"
>;

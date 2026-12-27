/**
 * Verifica token de invitación (GET /invitations/verify/:token).
 */
import { useQuery } from "@tanstack/react-query";
import { invitationsApi } from "../../infrastructure/invitationsApi";
import type { InvitationVerifyPayload } from "../../domain/entities";

export const verifyInvitationQueryKey = (token: string) =>
  ["invitations", "verify", token] as const;

export function useVerifyInvitation(token: string | null) {
  const trimmed = token?.trim() ?? "";

  const query = useQuery({
    queryKey: verifyInvitationQueryKey(trimmed),
    queryFn: () => invitationsApi.verify(trimmed),
    enabled: trimmed.length > 0,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // Sin datos, React Query vuelve a `pending` al reintentar: se distingue de la
  // primera revisión para no quitar la pantalla de la persona.
  const isRetrying = query.isPending && query.errorUpdateCount > 0;

  const isMissingToken = trimmed.length === 0;
  const data = query.data as InvitationVerifyPayload | undefined;

  return {
    isLoading: !isMissingToken && query.isPending && !isRetrying,
    isMissingToken,
    isError: query.isError || isRetrying,
    data,
    isValid: Boolean(data?.valid),
    errorMessage: isMissingToken
      ? "No se proporcionó un enlace válido"
      : data && !data.valid
        ? data.error || "Invitación no disponible"
        : null,
    retry: () => void query.refetch(),
    isRetrying,
    /** Ya se reintentó y volvió a fallar. */
    retryFailed: query.isError && query.errorUpdateCount > 1,
  };
}

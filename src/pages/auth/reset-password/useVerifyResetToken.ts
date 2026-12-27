/**
 * Verifica token de reset de contraseña (POST /auth/verify-reset-token).
 * Lectura idempotente — React Query dedupea StrictMode / remounts.
 */
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@shared/api";

export const verifyResetTokenQueryKey = (token: string) =>
  ["auth", "verify-reset-token", token] as const;

export type VerifyResetTokenResult =
  { valid: true; subdomain?: string } | { valid: false; error: string };

async function fetchVerifyResetToken(
  token: string,
): Promise<VerifyResetTokenResult> {
  const response = await apiClient.post<{
    message: string;
    data: {
      valid: boolean;
      error?: string;
      subdomain?: string;
    };
  }>("/auth/verify-reset-token", { token });

  if (response.data.valid) {
    return { valid: true, subdomain: response.data.subdomain };
  }
  return {
    valid: false,
    error: response.data.error || "Enlace inválido o expirado",
  };
}

export function useVerifyResetToken(token: string | null) {
  const trimmed = token?.trim() ?? "";

  const query = useQuery({
    queryKey: verifyResetTokenQueryKey(trimmed),
    queryFn: () => fetchVerifyResetToken(trimmed),
    enabled: trimmed.length > 0,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // Sin datos, React Query vuelve a `pending` al reintentar: se distingue de la
  // primera revisión para no quitar la pantalla de la persona.
  const isRetrying = query.isPending && query.errorUpdateCount > 0;

  return {
    isLoading: trimmed.length > 0 && query.isPending && !isRetrying,
    isMissingToken: trimmed.length === 0,
    result: query.data,
    isError: query.isError || isRetrying,
    errorMessage: query.data && !query.data.valid ? query.data.error : null,
    retry: () => void query.refetch(),
    isRetrying,
    /** Ya se reintentó y volvió a fallar. */
    retryFailed: query.isError && query.errorUpdateCount > 1,
  };
}

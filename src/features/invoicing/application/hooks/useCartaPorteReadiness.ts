import { useQuery } from "@tanstack/react-query";
import {
  invoiceQueryKeys,
  type CartaPorteReadinessQuery,
} from "@features/invoicing/domain";
import { invoicingApi } from "@features/invoicing/infrastructure";

export type UseCartaPorteReadinessParams = {
  tripId?: string | null;
  invoiceId?: string | null;
  billingScope?: string | null;
  attachCartaPorte?: boolean | null;
  enabled?: boolean;
  /** Al volver de corregir un dato se revisa otra vez, aunque la respuesta sea reciente. */
  recheckOnReturn?: boolean;
};

export function useCartaPorteReadiness(params: UseCartaPorteReadinessParams) {
  const tripId = params.tripId?.trim() || null;
  const invoiceId = params.invoiceId?.trim() || null;
  const hasExactlyOne = Boolean(tripId) !== Boolean(invoiceId);
  const enabled = (params.enabled ?? true) && hasExactlyOne;

  const query: CartaPorteReadinessQuery | null = invoiceId
    ? { invoiceId }
    : tripId
      ? {
          tripId,
          billingScope: params.billingScope ?? undefined,
          attachCartaPorte:
            typeof params.attachCartaPorte === "boolean"
              ? params.attachCartaPorte
              : undefined,
        }
      : null;

  return useQuery({
    queryKey: invoiceQueryKeys.cartaPorteReadiness({
      tripId,
      invoiceId,
      billingScope: params.billingScope ?? null,
      attachCartaPorte:
        typeof params.attachCartaPorte === "boolean"
          ? params.attachCartaPorte
          : null,
    }),
    queryFn: () => {
      if (!query) {
        throw new Error("carta-porte-readiness requiere tripId o invoiceId");
      }
      return invoicingApi.getCartaPorteReadiness(query);
    },
    staleTime: 30_000,
    ...(params.recheckOnReturn
      ? { refetchOnMount: "always" as const, refetchOnWindowFocus: "always" as const }
      : {}),
    enabled,
  });
}

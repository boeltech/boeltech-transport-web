/**
 * A1-F1 — refresca Carta Porte readiness al volver del viaje.
 * Mismo patrón que useRefreshDispatchOnReturn (armado + visibility / remount).
 */

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { invoiceQueryKeys } from "@features/invoicing/domain";

export const CARTA_PORTE_READINESS_REFRESH_ARM_WINDOW_MS = 30 * 60 * 1000;

let armedUntil = 0;
const armListeners = new Set<() => void>();

export function invalidateCartaPorteReadinessQueries(
  queryClient: QueryClient,
  refetchType: "none" | "active",
): void {
  void queryClient.invalidateQueries({
    queryKey: [...invoiceQueryKeys.all, "carta-porte-readiness"],
    refetchType,
  });
}

/** Arma el refresco al clic en «Corregir en el viaje». */
export function armCartaPorteReadinessRefreshOnReturn(
  now: number = Date.now(),
): void {
  armedUntil = now + CARTA_PORTE_READINESS_REFRESH_ARM_WINDOW_MS;
  for (const listener of armListeners) listener();
}

/** Solo tests / diagnóstico. */
export function isCartaPorteReadinessRefreshArmed(
  now: number = Date.now(),
): boolean {
  return armedUntil > now;
}

/** Monta el listener (CreateInvoicePage). */
export function useRefreshCartaPorteReadinessOnReturn(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof document === "undefined") return;

    const onArm = () =>
      invalidateCartaPorteReadinessQueries(queryClient, "none");
    const refetchIfArmed = () => {
      if (armedUntil === 0) return;
      if (Date.now() > armedUntil) {
        armedUntil = 0;
        return;
      }
      invalidateCartaPorteReadinessQueries(queryClient, "active");
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      refetchIfArmed();
    };

    // Remount al volver del viaje (SPA): si quedó armado, refetch ya.
    refetchIfArmed();

    armListeners.add(onArm);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      armListeners.delete(onArm);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [queryClient]);
}

/**
 * Refresco armado de Envíos al volver a la pestaña (pedido
 * envios-titulos-y-avisos-receptor, P10 · criterio 16 · TEC C.4).
 *
 * «Agregar como cliente» abre el alta en otra pestaña, que tiene su propio
 * QueryClient: la invalidación de `useCreateClient` no llega aquí. Marcar viejo
 * una sola vez no basta (si el usuario vuelve antes de guardar, el refetch
 * consume la marca y por 5 min no hay otro). Por eso el clic **arma** un
 * refresco: mientras esté armado (máx. 30 min o hasta desmontar la página),
 * cada `visibilitychange → visible` vuelve a pedir Por enviar y destinatarios.
 */

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { invoiceQueryKeys } from "@features/invoicing/domain";

/** Ventana máxima del refresco armado. */
export const DISPATCH_REFRESH_ARM_WINDOW_MS = 30 * 60 * 1000;

const SEND_RECIPIENTS_SEGMENT = "send-recipients";
const PAYMENT_SEND_RECIPIENTS_SEGMENT = "payment-send-recipients";

let armedUntil = 0;
const armListeners = new Set<() => void>();

/** Por enviar + destinatarios (factura y REP) de Envíos. */
export function invalidateDispatchSendQueries(
  queryClient: QueryClient,
  refetchType: "none" | "active",
): void {
  void queryClient.invalidateQueries({
    queryKey: invoiceQueryKeys.dispatchDocuments(),
    refetchType,
  });
  const [root] = invoiceQueryKeys.all;
  void queryClient.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey;
      if (key[0] !== root) return false;
      // detail(id) + "send-recipients"
      if (key[1] === "detail" && key[3] === SEND_RECIPIENTS_SEGMENT) {
        return true;
      }
      return key[1] === PAYMENT_SEND_RECIPIENTS_SEGMENT;
    },
    refetchType,
  });
}

/**
 * Arma el refresco (clic en «Agregar como cliente»). Sin QueryClient: el aviso
 * no necesita provider; la página que monta `useRefreshDispatchOnReturn`
 * marca viejos los datos en cuanto se arma.
 */
export function armDispatchRefreshOnReturn(now: number = Date.now()): void {
  armedUntil = now + DISPATCH_REFRESH_ARM_WINDOW_MS;
  for (const listener of armListeners) listener();
}

/** Solo tests / diagnóstico. */
export function isDispatchRefreshArmed(now: number = Date.now()): boolean {
  return armedUntil > now;
}

/** Monta el listener del refresco armado (página de Envíos). */
export function useRefreshDispatchOnReturn(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof document === "undefined") return;

    const onArm = () => invalidateDispatchSendQueries(queryClient, "none");
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (armedUntil === 0) return;
      if (Date.now() > armedUntil) {
        armedUntil = 0;
        return;
      }
      invalidateDispatchSendQueries(queryClient, "active");
    };

    armListeners.add(onArm);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      armListeners.delete(onArm);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      armedUntil = 0;
    };
  }, [queryClient]);
}

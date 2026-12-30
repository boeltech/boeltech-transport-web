import { useEffect, useState } from "react";
import type { CartaPorteReadiness } from "@features/invoicing/domain";

import { useCartaPorteReadiness } from "./useCartaPorteReadiness";

/** Contando reintentos: después de esto se deja timbrar aunque no haya respuesta. */
export const CARTA_PORTE_CHECK_MAX_WAIT_MS = 10_000;

export type DraftCartaPorteCheck = {
  /** Solo un resultado que sigue vigente; `null` mientras se revisa o si falló. */
  readiness: CartaPorteReadiness | null;
  check: "checking" | "failed" | null;
};

/**
 * Revisión de Carta Porte en el detalle del borrador. Una falla de la API nunca
 * deja inactivo «Timbrar»: solo lo hace una respuesta válida de «incompleta».
 */
export function useDraftCartaPorteCheck(params: {
  invoiceId: string | null;
  enabled: boolean;
}): DraftCartaPorteCheck {
  const { data, fetchStatus, isError, dataUpdatedAt, errorUpdatedAt } =
    useCartaPorteReadiness({ ...params, recheckOnReturn: true });

  // Incluye la consulta en pausa (sin red o con la pestaña oculta).
  const isWaiting = fetchStatus !== "idle";
  const [waitedTooLong, setWaitedTooLong] = useState(false);

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(
      () => setWaitedTooLong(true),
      CARTA_PORTE_CHECK_MAX_WAIT_MS,
    );
    return () => {
      clearTimeout(timer);
      setWaitedTooLong(false);
    };
  }, [isWaiting, params.invoiceId]);

  if (!params.enabled) return { readiness: null, check: null };

  // Tras una falla, reintentar no vuelve a bloquear el botón.
  if (isError || errorUpdatedAt > dataUpdatedAt) {
    return { readiness: null, check: "failed" };
  }

  // Mientras se revisa otra vez no se afirma que falta el dato anterior.
  const wasIncomplete = data?.applies === true && !data.ready;
  if (isWaiting && (!data || wasIncomplete)) {
    return { readiness: null, check: waitedTooLong ? "failed" : "checking" };
  }

  return { readiness: data ?? null, check: null };
}

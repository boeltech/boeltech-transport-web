import { useEffect } from "react";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { useFleetPositions, useGpsTrackingEntitlement } from "../../application";
import { isModuleNotEntitledError } from "../utils/isModuleNotEntitledError";
import { usePageClock } from "./usePageClock";

/** Cuatro consultas perdidas: lo recibido ya no se muestra como actual. */
const DATA_LIMIT_MS = 2 * 60_000;

export function isGpsDisabledError(error: unknown): boolean {
  return isApiError(error) && error.code === "GPS_TRACKING_DISABLED";
}

/** Posiciones de la flota y si se pueden presentar como actuales. */
export function useFleetTracking() {
  const { canUseModule } = useGpsTrackingEntitlement();
  const query = useFleetPositions({ enabled: canUseModule });
  const clock = usePageClock();
  // Un dato recién llegado puede ser posterior al último tic.
  const nowMs = Math.max(clock.nowMs, query.dataUpdatedAt);

  /** Fallback si unknown dejó pasar y la API respondió MODULE_NOT_ENTITLED. */
  const notEntitled = query.isError && isModuleNotEntitledError(query.error);
  const disabled = query.isError && isGpsDisabledError(query.error);
  const data = notEntitled ? undefined : query.data;
  // Hora local de la respuesta: no depende del reloj del servidor.
  const isExpired = data != null && nowMs - query.dataUpdatedAt > DATA_LIMIT_MS;
  /** Todo es última posición conocida. Sin red la consulta se pausa y nunca da error. */
  const trackingDown =
    data != null && (query.isError || query.isPaused || isExpired);
  /** Al volver a la página se degradan los datos, pero el aviso espera la respuesta. */
  const rechecking = !query.isError && clock.isSettling;
  const hasNoData = !data && (query.isError || query.isPaused);

  const { refetch } = query;
  useEffect(() => {
    if (!isExpired || !canUseModule || document.hidden) return;
    // Al despertar no siempre hay cambio de visibilidad; si ya hay una en curso, se une a ella.
    void refetch({ cancelRefetch: false });
  }, [isExpired, canUseModule, refetch, clock.resumedAt]);

  return {
    canUseModule,
    data,
    nowMs,
    notEntitled,
    disabled,
    trackingDown,
    rechecking,
    hasNoData,
    refetch,
  };
}

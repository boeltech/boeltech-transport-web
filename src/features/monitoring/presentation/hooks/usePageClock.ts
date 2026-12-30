import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

const TICK_MS = 30_000;
const CHECK_MS = 1_000;
/** Un hueco así entre revisiones de cada segundo es una computadora suspendida. */
const SUSPENDED_MS = 5_000;
/** Plazo para que responda la consulta que sale al abrir o volver a la página. */
export const SETTLE_MS = 10_000;

export interface PageClock {
  readonly nowMs: number;
  /** Última vez que la página se abrió, volvió a verse o despertó. */
  readonly resumedAt: number;
  /** Oculta o recién vuelta: aún no se puede afirmar que el servicio falla. */
  readonly isSettling: boolean;
}

function read(resumedAt: number): PageClock {
  const nowMs = Date.now();
  return {
    nowMs,
    resumedAt,
    isSettling: document.hidden || nowMs - resumedAt < SETTLE_MS,
  };
}

/** Reloj de la pantalla: las antigüedades avanzan aunque no lleguen datos. */
export function usePageClock(): PageClock {
  const [clock, setClock] = useState(() => read(Date.now()));

  useEffect(() => {
    let resumedAt = Date.now();
    let checkedAt = resumedAt;

    const check = () => {
      const now = Date.now();
      if (!document.hidden && now - checkedAt > SUSPENDED_MS) resumedAt = now;
      checkedAt = now;
      const next = read(resumedAt);
      setClock((prev) =>
        prev.isSettling === next.isSettling &&
        prev.resumedAt === next.resumedAt &&
        Math.abs(next.nowMs - prev.nowMs) < TICK_MS
          ? prev
          : next,
      );
    };
    const handleVisibility = () => {
      if (!document.hidden) resumedAt = checkedAt = Date.now();
      // Antes del siguiente cuadro: al volver no se alcanza a ver un dato viejo como actual.
      flushSync(check);
    };

    const id = window.setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return clock;
}

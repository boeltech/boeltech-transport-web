import type { Map as MapboxMap } from "mapbox-gl";

/**
 * Mapbox puede quedarse sin cargar y sin avisar error (red retenida, proxy). 20 s sin
 * recibir nada es más de lo que tarda una respuesta en una red lenta.
 */
export const MAP_LOAD_STALL_MS = 20_000;

/**
 * Avisa una sola vez si la carga deja de avanzar antes de `load`. Devuelve cómo cancelarlo.
 * Con la pestaña oculta no cuenta: Mapbox pinta con requestAnimationFrame y ahí no avanza.
 */
export function watchMapLoad(map: MapboxMap, onStall: () => void): () => void {
  let timer: number | undefined;

  const restart = () => {
    window.clearTimeout(timer);
    if (document.hidden) return;
    timer = window.setTimeout(() => {
      stop();
      onStall();
    }, MAP_LOAD_STALL_MS);
  };
  const stop = () => {
    window.clearTimeout(timer);
    map.off("data", restart);
    map.off("load", stop);
    document.removeEventListener("visibilitychange", restart);
  };

  // `data` cubre estilo, fuentes y teselas: `styledata` y `sourcedata` se derivan de él.
  map.on("data", restart);
  map.on("load", stop);
  document.addEventListener("visibilitychange", restart);
  restart();
  return stop;
}

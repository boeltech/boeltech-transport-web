import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

import { useMapboxStyle } from "@shared/geolocation/application/hooks/useMapboxStyle";
import { watchMapLoad } from "../components/watchMapLoad";

const DEFAULT_CENTER: [number, number] = [-102.5528, 23.6345];
const DEFAULT_ZOOM = 4.8;

export interface MonitoringMapOptions {
  readonly token: string;
  /** Nombre accesible del mapa. */
  readonly title: string;
  /** Agrega las capas propias de la pantalla; devuelve cómo quitarlas. */
  readonly onCreate: (map: mapboxgl.Map) => () => void;
  readonly onResize: (map: mapboxgl.Map) => void;
  /** Sin WebGL, el estilo no cargó o la carga se quedó sin avanzar. */
  readonly onUnavailable: () => void;
}

/** Mapa de Monitoreo: creación, tema, carga, falla y tamaño. */
export function useMonitoringMap(options: MonitoringMapOptions) {
  const { token } = options;
  const mapboxStyle = useMapboxStyle();
  const [loaded, setLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const styleRef = useRef(mapboxStyle);
  const latestRef = useRef(options);

  useEffect(() => {
    latestRef.current = options;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: mapboxgl.Map;
    try {
      mapboxgl.accessToken = token;
      map = new mapboxgl.Map({
        container,
        style: styleRef.current,
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        attributionControl: false,
        language: "es",
        // Siempre al norte: el giro del camión se lee como rumbo.
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        locale: { "Map.Title": latestRef.current.title },
      });
    } catch {
      latestRef.current.onUnavailable();
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new mapboxgl.AttributionControl({ compact: false }));
    mapRef.current = map;
    const removeLayers = latestRef.current.onCreate(map);

    const cancelWatch = watchMapLoad(map, () =>
      latestRef.current.onUnavailable(),
    );
    let styleReady = false;
    map.once("style.load", () => {
      styleReady = true;
    });
    map.once("load", () => setLoaded(true));
    map.on("error", () => {
      if (styleReady) return;
      cancelWatch();
      latestRef.current.onUnavailable();
    });

    const observer = new ResizeObserver(() => {
      map.resize();
      latestRef.current.onResize(map);
    });
    observer.observe(container);

    return () => {
      cancelWatch();
      observer.disconnect();
      removeLayers();
      map.remove();
      mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (styleRef.current === mapboxStyle) return;
    styleRef.current = mapboxStyle;
    mapRef.current?.setStyle(mapboxStyle);
  }, [mapboxStyle]);

  return { containerRef, mapRef, loaded };
}

/** Mueve el mapa solo si el punto queda fuera o pegado a la orilla; no cambia el zoom. */
export function revealPoint(
  map: mapboxgl.Map,
  center: readonly [number, number],
): void {
  const target: [number, number] = [center[0], center[1]];
  const { x, y } = map.project(target);
  const { clientWidth, clientHeight } = map.getContainer();
  const margin = Math.min(56, clientHeight / 3);
  const visible =
    x >= margin &&
    y >= margin &&
    x <= clientWidth - margin &&
    y <= clientHeight - margin;
  if (!visible) map.easeTo({ center: target, duration: 500 });
}

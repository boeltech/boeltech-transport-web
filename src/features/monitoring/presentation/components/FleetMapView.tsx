import { useEffect, useRef, useState, type ReactNode } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { LocateFixed, Minus, Plus } from "lucide-react";

import { useMapboxStyle } from "@shared/geolocation/application/hooks/useMapboxStyle";
import { cn } from "@shared/lib/utils/cn";
import { monitoringCopy } from "../copy/monitoringCopy";
import type { FleetUnit } from "../utils/fleetUnits";
import { FleetMapLegend } from "./FleetMapLegend";
import {
  FleetMarkerLayer,
  fleetBounds,
  fleetFramePadding,
} from "./FleetMarkerLayer";
import { watchMapLoad } from "./watchMapLoad";

const DEFAULT_CENTER: [number, number] = [-102.5528, 23.6345];
const DEFAULT_ZOOM = 4.8;
const FRAME_MAX_ZOOM = 12;
/** Llegar desde otra pantalla con una unidad elegida abre a escala de ciudad. */
const ENTRY_ZOOM = 12;

/** Objeto nuevo en cada elección: volver a elegir la misma unidad la trae a la vista. */
export interface FleetSelection {
  readonly vehicleId: string;
}

export interface FleetMapViewProps {
  readonly token: string;
  /** Unidades con posición que pasan la búsqueda y el filtro. */
  readonly units: FleetUnit[];
  readonly selection: FleetSelection | null;
  /** Celular: controles de 44 px, sin botones de zoom y leyenda tras un botón. */
  readonly compact: boolean;
  readonly onSelect: (vehicleId: string) => void;
  /** Sin WebGL, el estilo no cargó o la carga se quedó sin avanzar. */
  readonly onUnavailable: () => void;
}

function frameFleet(
  map: mapboxgl.Map,
  units: readonly FleetUnit[],
  animate: boolean,
): void {
  if (units.length === 0) return;
  map.fitBounds(fleetBounds(units), {
    padding: fleetFramePadding(map),
    maxZoom: FRAME_MAX_ZOOM,
    duration: animate ? 600 : 0,
  });
}

/** Mueve el mapa solo si la unidad queda fuera o pegada a la orilla; no cambia el zoom. */
function revealUnit(map: mapboxgl.Map, unit: FleetUnit | undefined): void {
  if (!unit) return;
  const center: [number, number] = [
    unit.position.longitude!,
    unit.position.latitude!,
  ];
  const { x, y } = map.project(center);
  const { clientWidth, clientHeight } = map.getContainer();
  const margin = Math.min(56, clientHeight / 3);
  const visible =
    x >= margin &&
    y >= margin &&
    x <= clientWidth - margin &&
    y <= clientHeight - margin;
  if (!visible) map.easeTo({ center, duration: 500 });
}

const CONTROL_FOCUS =
  "outline-none focus-visible:z-10 focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_5px_var(--ring),0_0_0_7px_var(--card),0_0_0_8px_var(--foreground)]";

function MapControl({
  label,
  onClick,
  className,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "relative flex cursor-pointer items-center justify-center border border-muted-foreground bg-card text-foreground hover:bg-accent [&_svg]:size-4",
        CONTROL_FOCUS,
        className,
      )}
    >
      {children}
    </button>
  );
}

export function FleetMapView({
  token,
  units,
  selection,
  compact,
  onSelect,
  onUnavailable,
}: FleetMapViewProps) {
  const copy = monitoringCopy.fleet;
  const mapboxStyle = useMapboxStyle();
  const [loaded, setLoaded] = useState(false);
  const [hasLeaders, setHasLeaders] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const layerRef = useRef<FleetMarkerLayer | null>(null);
  const styleRef = useRef(mapboxStyle);
  /** Primera carga ya encuadrada: los refrescos de 30 s no mueven el mapa. */
  const framedRef = useRef(false);
  const revealedRef = useRef<FleetSelection | null>(null);
  const latestRef = useRef({ units, selection, onSelect, onUnavailable });

  useEffect(() => {
    latestRef.current = { units, selection, onSelect, onUnavailable };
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
        locale: { "Map.Title": monitoringCopy.fleet.title },
      });
    } catch {
      latestRef.current.onUnavailable();
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new mapboxgl.AttributionControl({ compact: false }));
    mapRef.current = map;
    layerRef.current = new FleetMarkerLayer(
      map,
      (vehicleId) => latestRef.current.onSelect(vehicleId),
      setHasLeaders,
    );
    framedRef.current = false;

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
      const { units: current, selection: selected } = latestRef.current;
      if (framedRef.current && selected) {
        revealUnit(
          map,
          current.find((unit) => unit.id === selected.vehicleId),
        );
      }
    });
    observer.observe(container);

    return () => {
      cancelWatch();
      observer.disconnect();
      layerRef.current?.destroy();
      layerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (styleRef.current === mapboxStyle) return;
    styleRef.current = mapboxStyle;
    mapRef.current?.setStyle(mapboxStyle);
  }, [mapboxStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const selected = units.find((unit) => unit.id === selection?.vehicleId);

    if (!framedRef.current && units.length > 0) {
      framedRef.current = true;
      revealedRef.current = selection;
      if (selected) {
        map.jumpTo({
          center: [selected.position.longitude!, selected.position.latitude!],
          zoom: ENTRY_ZOOM,
        });
      } else {
        frameFleet(map, units, false);
      }
    } else if (revealedRef.current !== selection) {
      revealedRef.current = selection;
      revealUnit(map, selected);
    }

    layerRef.current?.update({
      units,
      selectedId: selection?.vehicleId ?? null,
      touch: compact,
    });
  }, [units, selection, compact, token]);

  const center = (
    <MapControl
      label={copy.center}
      onClick={() => mapRef.current && frameFleet(mapRef.current, units, true)}
      className={compact ? "size-11 rounded-md" : "size-9 rounded-md"}
    >
      <LocateFixed aria-hidden />
    </MapControl>
  );

  return (
    <div className="absolute inset-0" data-testid="fleet-map-view">
      <div
        ref={containerRef}
        className={cn(
          "h-full w-full font-sans!",
          // El CSS de Mapbox no está en capas: solo `!` lo sustituye.
          "[&_.mapboxgl-ctrl-attrib]:bg-card! [&_.mapboxgl-ctrl-attrib]:text-foreground!",
          "[&_.mapboxgl-ctrl-attrib_a]:text-foreground! [&_.mapboxgl-ctrl-attrib_a]:underline! [&_.mapbox-improve-map]:font-normal!",
        )}
      />
      {loaded ? null : (
        <p
          role="status"
          className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] text-foreground"
        >
          {copy.mapLoading}
        </p>
      )}
      {compact ? (
        <div className="absolute right-3 top-3 z-10">{center}</div>
      ) : (
        <div className="absolute left-4 top-4 z-10 flex flex-col gap-2">
          <div className="flex flex-col">
            <MapControl
              label={copy.zoomIn}
              onClick={() => mapRef.current?.zoomIn()}
              className="size-9 rounded-t-md"
            >
              <Plus aria-hidden />
            </MapControl>
            <MapControl
              label={copy.zoomOut}
              onClick={() => mapRef.current?.zoomOut()}
              className="-mt-px size-9 rounded-b-md"
            >
              <Minus aria-hidden />
            </MapControl>
          </div>
          {center}
        </div>
      )}
      <FleetMapLegend compact={compact} showPlace={hasLeaders} />
    </div>
  );
}

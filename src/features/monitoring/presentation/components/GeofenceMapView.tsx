import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";

import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { revealPoint, useMonitoringMap } from "../hooks/useMonitoringMap";
import type { FleetUnit } from "../utils/fleetUnits";
import { circleRing, isCircleVisible } from "../utils/geofenceGeometry";
import type { FleetMarkerItem } from "../utils/layoutFleetMarkers";
import {
  FleetMarkerLayer,
  fleetBounds,
  fleetFramePadding,
} from "./FleetMarkerLayer";
import { GeofenceCircleLayer, type GeofenceCircle } from "./GeofenceCircleLayer";
import { GeofenceMapLegend } from "./GeofenceMapLegend";
import { GeofenceMarkerLayer, toGeofencePoint } from "./GeofenceMarkerLayer";
import { MonitoringMapFrame } from "./MonitoringMapFrame";

const FRAME_MAX_ZOOM = 14;
const CIRCLE_MAX_ZOOM = 16;

/** Objeto nuevo en cada elección: volver a elegir la misma la trae a la vista. */
export interface GeofenceSelection {
  readonly geofenceId: string;
}

export interface GeofenceMapViewProps {
  readonly token: string;
  /** `null` mientras carga: el primer encuadre las espera. */
  readonly geofences: readonly Geofence[] | null;
  /** Unidades con posición actual; vacío con el rastreo caído. */
  readonly units: readonly FleetUnit[];
  readonly selection: GeofenceSelection | null;
  /** Celular: controles de 44 px, sin botones de zoom y leyenda tras un botón. */
  readonly compact: boolean;
  readonly onSelect: (geofenceId: string) => void;
  readonly onUnavailable: () => void;
}

interface Layers {
  readonly circles: GeofenceCircleLayer;
  readonly places: GeofenceMarkerLayer;
  readonly units: FleetMarkerLayer;
}

const NO_GEOFENCES: readonly Geofence[] = [];

/** Círculos que se alcanzan a ver a este zoom. */
function visibleCircles(
  geofences: readonly Geofence[],
  selectedId: string | null,
  zoom: number,
): GeofenceCircle[] {
  return geofences
    .map(toGeofencePoint)
    .filter((point) => isCircleVisible(point, zoom))
    .map((point) =>
      point.id === selectedId
        ? { ...point, state: "selected" }
        : { ...point, state: "rest", unfilled: selectedId != null },
    );
}

function frameAll(
  map: mapboxgl.Map,
  geofences: readonly Geofence[],
  units: readonly FleetUnit[],
  animate: boolean,
): void {
  if (geofences.length === 0 && units.length === 0) return;
  const bounds = geofences.reduce(
    (all, g) => all.extend([g.longitude, g.latitude]),
    geofences.length > 0 ? new mapboxgl.LngLatBounds() : fleetBounds(units),
  );
  map.fitBounds(bounds, {
    padding: fleetFramePadding(map),
    maxZoom: FRAME_MAX_ZOOM,
    duration: animate ? 600 : 0,
  });
}

/** El círculo completo a la vista. Mapbox no anima si la persona redujo el movimiento. */
function frameCircle(
  map: mapboxgl.Map,
  geofence: Geofence,
  animate: boolean,
): void {
  const bounds = circleRing(toGeofencePoint(geofence)).reduce(
    (all, point) => all.extend(point),
    new mapboxgl.LngLatBounds(),
  );
  map.fitBounds(bounds, {
    padding: fleetFramePadding(map),
    maxZoom: CIRCLE_MAX_ZOOM,
    duration: animate ? 500 : 0,
  });
}

/** Mapa de Geocercas: círculos, lugares y, encima, las unidades en su punto. */
export function GeofenceMapView({
  token,
  geofences,
  units,
  selection,
  compact,
  onSelect,
  onUnavailable,
}: GeofenceMapViewProps) {
  const copy = monitoringCopy.geofences;
  const [hasLeaders, setHasLeaders] = useState(false);
  const layersRef = useRef<Layers | null>(null);
  /** Último acomodo de las unidades: marca el ritmo de los lugares y los círculos. */
  const unitLayoutRef = useRef<{
    items: readonly FleetMarkerItem[];
    zoom: number;
  } | null>(null);
  const framedRef = useRef(false);
  const focusedRef = useRef<GeofenceSelection | null>(null);

  const list = geofences ?? NO_GEOFENCES;
  const selectedId = selection?.geofenceId ?? null;
  const selected = list.find((g) => g.id === selectedId);

  const drawPlaces = () => {
    const layers = layersRef.current;
    const layout = unitLayoutRef.current;
    if (!layers || !layout) return;
    const names = new Map(units.map((unit) => [unit.id, unit.name]));
    layers.circles.update(visibleCircles(list, selectedId, layout.zoom));
    layers.places.update({
      geofences: list,
      selectedId,
      touch: compact,
      unitItems: layout.items,
      unitNameOf: (id) => names.get(id) ?? "",
      zoom: layout.zoom,
    });
  };
  const latestRef = useRef({ drawPlaces, onSelect });
  useEffect(() => {
    latestRef.current = { drawPlaces, onSelect };
  });

  const { containerRef, mapRef, loaded } = useMonitoringMap({
    token,
    title: copy.title,
    onUnavailable,
    onCreate: (map) => {
      const layers: Layers = {
        circles: new GeofenceCircleLayer(map),
        places: new GeofenceMarkerLayer(
          map,
          (geofenceId) => latestRef.current.onSelect(geofenceId),
          setHasLeaders,
        ),
        units: new FleetMarkerLayer(map, null, undefined, {
          fixedUnits: true,
          onLayout: (items, zoom) => {
            unitLayoutRef.current = { items, zoom };
            latestRef.current.drawPlaces();
          },
        }),
      };
      layersRef.current = layers;
      framedRef.current = false;
      return () => {
        layers.units.destroy();
        layers.places.destroy();
        layers.circles.destroy();
        layersRef.current = null;
        unitLayoutRef.current = null;
      };
    },
    onResize: (map) => {
      if (!framedRef.current || !selected) return;
      revealPoint(map, [selected.longitude, selected.latitude]);
    },
  });

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geofences) return;
    if (!framedRef.current) {
      if (geofences.length === 0 && units.length === 0) return;
      framedRef.current = true;
      focusedRef.current = selection;
      if (selected) frameCircle(map, selected, false);
      else frameAll(map, geofences, units, false);
    } else if (focusedRef.current !== selection) {
      // Recién creada, la elegida puede llegar después que su dirección.
      if (selection && !selected) return;
      focusedRef.current = selection;
      if (selected) frameCircle(map, selected, true);
    }
  }, [geofences, units, selection, selected, token, mapRef]);

  // Al acomodar las unidades se dibujan también los lugares (`onLayout`).
  useEffect(() => {
    layersRef.current?.units.update({
      units,
      selectedId: null,
      touch: compact,
    });
  }, [units, geofences, selectedId, compact, token]);

  const center = () => {
    const map = mapRef.current;
    if (!map) return;
    if (selected) frameCircle(map, selected, true);
    else frameAll(map, list, units, true);
  };

  return (
    <MonitoringMapFrame
      containerRef={containerRef}
      mapRef={mapRef}
      loaded={loaded}
      compact={compact}
      centerLabel={selected ? copy.centerSelected : copy.centerAll}
      onCenter={center}
      testId="geofence-map-view"
    >
      <GeofenceMapLegend
        compact={compact}
        showUnits={units.length > 0}
        showPlace={hasLeaders}
        showOffline={units.some((unit) => unit.signal === "offline")}
      />
    </MonitoringMapFrame>
  );
}

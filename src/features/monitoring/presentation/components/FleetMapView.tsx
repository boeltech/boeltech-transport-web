import { useEffect, useRef, useState } from "react";
import type { Map as MapboxMap } from "mapbox-gl";

import { monitoringCopy } from "../copy/monitoringCopy";
import { revealPoint, useMonitoringMap } from "../hooks/useMonitoringMap";
import type { FleetUnit } from "../utils/fleetUnits";
import { FleetMapLegend } from "./FleetMapLegend";
import {
  FleetMarkerLayer,
  fleetBounds,
  fleetFramePadding,
} from "./FleetMarkerLayer";
import { MonitoringMapFrame } from "./MonitoringMapFrame";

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
  map: MapboxMap,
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

function revealUnit(map: MapboxMap, unit: FleetUnit | undefined): void {
  if (!unit) return;
  revealPoint(map, [unit.position.longitude!, unit.position.latitude!]);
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
  const [hasLeaders, setHasLeaders] = useState(false);
  const layerRef = useRef<FleetMarkerLayer | null>(null);
  /** Primera carga ya encuadrada: los refrescos de 30 s no mueven el mapa. */
  const framedRef = useRef(false);
  const revealedRef = useRef<FleetSelection | null>(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  const { containerRef, mapRef, loaded } = useMonitoringMap({
    token,
    title: copy.title,
    onUnavailable,
    onCreate: (map) => {
      const layer = new FleetMarkerLayer(
        map,
        (vehicleId) => onSelectRef.current(vehicleId),
        setHasLeaders,
      );
      layerRef.current = layer;
      framedRef.current = false;
      return () => {
        layer.destroy();
        layerRef.current = null;
      };
    },
    onResize: (map) => {
      if (!framedRef.current || !selection) return;
      revealUnit(
        map,
        units.find((unit) => unit.id === selection.vehicleId),
      );
    },
  });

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
  }, [units, selection, compact, token, mapRef]);

  return (
    <MonitoringMapFrame
      containerRef={containerRef}
      mapRef={mapRef}
      loaded={loaded}
      compact={compact}
      centerLabel={copy.center}
      onCenter={() => mapRef.current && frameFleet(mapRef.current, units, true)}
      testId="fleet-map-view"
    >
      <FleetMapLegend compact={compact} showPlace={hasLeaders} />
    </MonitoringMapFrame>
  );
}

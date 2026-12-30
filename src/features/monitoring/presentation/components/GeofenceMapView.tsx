import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";

import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { revealPoint, useMonitoringMap } from "../hooks/useMonitoringMap";
import type { FleetUnit } from "../utils/fleetUnits";
import {
  circleFramePadding,
  legendCorner,
  pointsFramePadding,
  touchesLegend,
  type LegendCorner,
  type MapFrame,
} from "../utils/geofenceFraming";
import {
  circleDiameterPx,
  circleRing,
  isCircleVisible,
  type CircleShape,
} from "../utils/geofenceGeometry";
import type { FleetMarkerItem } from "../utils/layoutFleetMarkers";
import {
  FleetMarkerLayer,
  fleetBounds,
  fleetFramePadding,
} from "./FleetMarkerLayer";
import { GeofenceCircleLayer, type GeofenceCircle } from "./GeofenceCircleLayer";
import { GeofenceMapLegend } from "./GeofenceMapLegend";
import { GeofenceMarkerLayer, toGeofencePoint } from "./GeofenceMarkerLayer";
import { GeofencePinLayer, toMapPoint, type MapPoint } from "./GeofencePinLayer";
import { MonitoringMapFrame } from "./MonitoringMapFrame";

const FRAME_MAX_ZOOM = 14;
const CIRCLE_MAX_ZOOM = 16;
const CITY_ZOOM = 12;
/** Un círculo más chico que esta parte del mapa no deja ver qué calles toca. */
const MIN_CIRCLE_RATIO = 0.25;
const EDGE_PX = 8;

/** Objeto nuevo en cada elección: volver a elegir la misma la trae a la vista. */
export interface GeofenceSelection {
  readonly geofenceId: string;
}

/** Objeto nuevo en cada petición. `area`: solo mueve el mapa, sin poner el punto. */
export type GeofenceMapFocus =
  | { readonly kind: "circle" }
  | { readonly kind: "area"; readonly point: MapPoint };

/** Lo que dibuja el formulario de crear o editar. */
export interface GeofenceMapForm {
  /** La que se edita: su marcador y su círculo se cambian por los del formulario. */
  readonly geofenceId: string | null;
  readonly name: string;
  readonly point: MapPoint | null;
  /** Último radio válido. */
  readonly radiusM: number;
  readonly isRadiusValid: boolean;
  /** Cómo está guardada, si ya no es igual. */
  readonly previous: CircleShape | null;
  readonly crossingIds: ReadonlySet<string>;
  readonly focus: GeofenceMapFocus | null;
}

export interface GeofenceMapViewProps {
  readonly token: string;
  /** `null` mientras carga: el primer encuadre las espera. */
  readonly geofences: readonly Geofence[] | null;
  /** Unidades con posición actual; vacío con el rastreo caído. */
  readonly units: readonly FleetUnit[];
  readonly selection: GeofenceSelection | null;
  /** Mientras se crea o edita: un clic pone el punto y el pin se arrastra. */
  readonly form?: GeofenceMapForm | null;
  readonly onPointChange?: (point: MapPoint) => void;
  /** El mapa ya se ve: antes no se puede confirmar una geocerca. */
  readonly onReady?: () => void;
  /** Celular: controles de 44 px, sin botones de zoom y leyenda tras un botón. */
  readonly compact: boolean;
  /** Celular con la ficha completa: casi no hay mapa y el nombre taparía sus créditos. */
  readonly hideNames?: boolean;
  readonly onSelect: (geofenceId: string) => void;
  readonly onUnavailable: () => void;
}

interface Layers {
  readonly circles: GeofenceCircleLayer;
  readonly places: GeofenceMarkerLayer;
  readonly units: FleetMarkerLayer;
  readonly pin: GeofencePinLayer;
}

const NO_GEOFENCES: readonly Geofence[] = [];
const NO_IDS: ReadonlySet<string> = new Set();

function formCircle(form: GeofenceMapForm | null): CircleShape | null {
  if (!form?.point) return null;
  const { latitude, longitude } = form.point;
  return { lng: longitude, lat: latitude, radiusM: form.radiusM };
}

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

/** Los del formulario y, sin relleno, los demás. El que se cruza se distingue siempre. */
function formCircles(
  others: readonly Geofence[],
  form: GeofenceMapForm,
  zoom: number,
): GeofenceCircle[] {
  const circle = formCircle(form);
  const circles: GeofenceCircle[] = others.map((geofence) => ({
    ...toGeofencePoint(geofence),
    ...(form.crossingIds.has(geofence.id)
      ? { state: "crossing" }
      : { state: "rest", unfilled: circle != null }),
  }));
  if (form.previous) {
    circles.push({ ...form.previous, id: "previous", state: "previous" });
  }
  if (circle) {
    circles.push({
      ...circle,
      id: "form",
      state: form.isRadiusValid ? "editing" : "invalid",
    });
  }
  return circles.filter((c) => isCircleVisible(c, zoom));
}

function toFrame(map: mapboxgl.Map): MapFrame {
  const { clientWidth, clientHeight } = map.getContainer();
  return {
    width: clientWidth,
    height: clientHeight,
    padding: fleetFramePadding(map),
  };
}

/** Lo que ocupa la leyenda. En celular se abre y se cierra: no cuenta. */
function findLegend(map: mapboxgl.Map, compact: boolean): LegendCorner | null {
  if (compact) return null;
  const container = map.getContainer();
  return legendCorner(
    container.clientHeight,
    container.parentElement?.querySelector<HTMLElement>("#fleet-map-legend"),
  );
}

function frameAll(
  map: mapboxgl.Map,
  geofences: readonly Geofence[],
  units: readonly FleetUnit[],
  compact: boolean,
  animate: boolean,
): void {
  if (geofences.length === 0 && units.length === 0) return;
  const bounds = geofences.reduce(
    (all, g) => all.extend([g.longitude, g.latitude]),
    geofences.length > 0 ? new mapboxgl.LngLatBounds() : fleetBounds(units),
  );
  map.fitBounds(bounds, {
    padding: pointsFramePadding(
      toFrame(map),
      geofences.map(toGeofencePoint),
      FRAME_MAX_ZOOM,
      findLegend(map, compact),
    ),
    maxZoom: FRAME_MAX_ZOOM,
    duration: animate ? 600 : 0,
  });
}

/** El círculo completo a la vista, sin que lo tape la leyenda. Mapbox no anima si la persona redujo el movimiento. */
function frameCircle(
  map: mapboxgl.Map,
  circle: CircleShape,
  compact: boolean,
  animate: boolean,
): void {
  const bounds = circleRing(circle).reduce(
    (all, point) => all.extend(point),
    new mapboxgl.LngLatBounds(),
  );
  map.fitBounds(bounds, {
    padding: circleFramePadding(
      toFrame(map),
      circle,
      CIRCLE_MAX_ZOOM,
      findLegend(map, compact),
    ),
    maxZoom: CIRCLE_MAX_ZOOM,
    duration: animate ? 500 : 0,
  });
}

/** Cabe completo, la leyenda no lo tapa y, si se pide, se ve lo bastante grande para juzgar qué toca. */
function isCircleFramed(
  map: mapboxgl.Map,
  circle: CircleShape,
  compact: boolean,
  mustBeLarge: boolean,
): boolean {
  const { clientWidth, clientHeight } = map.getContainer();
  const diameter = circleDiameterPx(circle, map.getZoom());
  const { x, y } = map.project([circle.lng, circle.lat]);
  const reach = diameter / 2 + EDGE_PX;
  const fits =
    x >= reach &&
    y >= reach &&
    x <= clientWidth - reach &&
    y <= clientHeight - reach;
  const legend = findLegend(map, compact);
  const isCovered = legend != null && touchesLegend(x, y, diameter / 2, legend);
  const isLarge =
    diameter >= Math.min(clientWidth, clientHeight) * MIN_CIRCLE_RATIO;
  return fits && !isCovered && (isLarge || !mustBeLarge);
}

/** Mapa de Geocercas: círculos, lugares y, encima, las unidades en su punto. */
export function GeofenceMapView({
  token,
  geofences,
  units,
  selection,
  form = null,
  compact,
  hideNames = false,
  onSelect,
  onPointChange,
  onReady,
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

  const focusedFormRef = useRef<GeofenceMapFocus | null>(null);
  /** Último punto y radio que se atendieron. */
  const seenCircleRef = useRef<CircleShape | null>(null);

  const list = geofences ?? NO_GEOFENCES;
  const selectedId = form ? null : (selection?.geofenceId ?? null);
  const selected = list.find((g) => g.id === selectedId);
  const circle = formCircle(form);
  const centered = circle ?? (selected ? toGeofencePoint(selected) : null);

  const drawPlaces = () => {
    const layers = layersRef.current;
    const layout = unitLayoutRef.current;
    if (!layers || !layout) return;
    const { zoom } = layout;
    const names = new Map(units.map((unit) => [unit.id, unit.name]));
    const places = form ? list.filter((g) => g.id !== form.geofenceId) : list;
    const circles = form
      ? formCircles(places, form, zoom)
      : visibleCircles(places, selectedId, zoom);
    layers.circles.update(circles);
    const crossing = circles.filter((c) => c.state === "crossing");
    layers.pin.update({
      point: form?.point ?? null,
      label: copy.pinLabel(form?.name.trim() ?? ""),
      previous: circles.find((c) => c.state === "previous") ?? null,
    });
    layers.places.update({
      geofences: places,
      selectedId,
      crossingIds:
        crossing.length > 0 ? new Set(crossing.map((c) => c.id)) : NO_IDS,
      inert: form != null,
      touch: compact,
      hideNames,
      unitItems: layout.items,
      unitNameOf: (id) => names.get(id) ?? "",
      zoom,
    });
  };
  const placePoint = (point: MapPoint) => {
    if (form) onPointChange?.(point);
  };
  const latestRef = useRef({ drawPlaces, placePoint, onSelect, onReady });
  useEffect(() => {
    latestRef.current = { drawPlaces, placePoint, onSelect, onReady };
  });

  const { containerRef, mapRef, loaded } = useMonitoringMap({
    token,
    title: copy.title,
    onUnavailable,
    onCreate: (map) => {
      const pin = new GeofencePinLayer(map, (point) =>
        latestRef.current.placePoint(point),
      );
      const handleClick = (event: mapboxgl.MapMouseEvent) => {
        if (pin.isBusy()) return;
        latestRef.current.placePoint(toMapPoint(event.lngLat));
      };
      map.on("click", handleClick);
      const layers: Layers = {
        pin,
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
        map.off("click", handleClick);
        pin.destroy();
        layers.units.destroy();
        layers.places.destroy();
        layers.circles.destroy();
        layersRef.current = null;
        unitLayoutRef.current = null;
      };
    },
    onResize: (map) => {
      if (!framedRef.current || !centered) return;
      revealPoint(map, [centered.lng, centered.lat]);
    },
  });

  useEffect(() => {
    if (loaded) latestRef.current.onReady?.();
  }, [loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geofences) return;
    if (form) return;
    if (!framedRef.current) {
      if (geofences.length === 0 && units.length === 0) return;
      framedRef.current = true;
      focusedRef.current = selection;
      if (selected) frameCircle(map, toGeofencePoint(selected), compact, false);
      else frameAll(map, geofences, units, compact, false);
    } else if (focusedRef.current !== selection) {
      // Recién creada, la elegida puede llegar después que su dirección.
      if (selection && !selected) return;
      focusedRef.current = selection;
      if (selected) frameCircle(map, toGeofencePoint(selected), compact, true);
    }
  }, [geofences, units, selection, selected, form, compact, token, mapRef]);

  // Al crear o editar, el círculo completo debe quedar a la vista antes de guardarlo.
  useEffect(() => {
    const map = mapRef.current;
    if (!form) {
      focusedFormRef.current = null;
      seenCircleRef.current = null;
      return;
    }
    if (!map || !geofences) return;
    const seen = seenCircleRef.current;
    const isFirst = !framedRef.current;
    const isFocus = form.focus != null && form.focus !== focusedFormRef.current;
    focusedFormRef.current = form.focus;
    seenCircleRef.current = circle;

    if (isFocus && form.focus?.kind === "area") {
      framedRef.current = true;
      const { longitude, latitude } = form.focus.point;
      map.easeTo({
        center: [longitude, latitude],
        zoom: CITY_ZOOM,
        duration: 500,
      });
      return;
    }
    if (!circle) {
      if (!isFirst || (geofences.length === 0 && units.length === 0)) return;
      framedRef.current = true;
      frameAll(map, geofences, units, compact, false);
      return;
    }
    framedRef.current = true;
    const isMoved = seen?.lng !== circle.lng || seen?.lat !== circle.lat;
    const isResized = seen?.radiusM !== circle.radiusM;
    if (!isFirst && !isFocus && !isMoved && !isResized) return;
    if (!isFocus && layersRef.current?.pin.isBusy()) return;
    if (isFirst || isFocus || !isCircleFramed(map, circle, compact, isMoved)) {
      frameCircle(map, circle, compact, !isFirst);
    }
  }, [geofences, units, form, circle, compact, token, mapRef]);

  // Al acomodar las unidades se dibujan también los lugares (`onLayout`).
  useEffect(() => {
    layersRef.current?.units.update({
      units,
      selectedId: null,
      touch: compact,
    });
  }, [units, geofences, selectedId, form, compact, hideNames, token]);

  const center = () => {
    const map = mapRef.current;
    if (!map) return;
    if (centered) frameCircle(map, centered, compact, true);
    else frameAll(map, list, units, compact, true);
  };

  return (
    <MonitoringMapFrame
      containerRef={containerRef}
      mapRef={mapRef}
      loaded={loaded}
      compact={compact}
      centerLabel={centered ? copy.centerSelected : copy.centerAll}
      onCenter={center}
      testId="geofence-map-view"
    >
      <GeofenceMapLegend
        compact={compact}
        editing={form != null}
        showUnits={units.length > 0}
        showPlace={hasLeaders}
        showOffline={units.some((unit) => unit.signal === "offline")}
      />
    </MonitoringMapFrame>
  );
}

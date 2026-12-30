import mapboxgl from "mapbox-gl";

import { monitoringCopy } from "../copy/monitoringCopy";
import { fleetMarkerLabel, type FleetUnit } from "../utils/fleetUnits";
import {
  layoutFleetMarkers,
  type FleetMarkerItem,
  type FleetPoint,
} from "../utils/layoutFleetMarkers";
import { unitsWithCoveringTag } from "../utils/layoutGeofenceNames";
import {
  createFleetGroupMarkerElement,
  createFleetMarkerElement,
  paintFleetGroupMarker,
  paintFleetMarker,
  type FleetGroupMarkerParams,
  type FleetMarkerParams,
} from "./FleetMapMarker";
import {
  createFleetLeaderElement,
  createFleetPlaceElement,
  paintFleetLeader,
} from "./FleetMapLeader";

const TAG_MIN_ZOOM = 10;
const UNIT_HALF_PX = 14;
const TOUCH_HALF_PX = 22;
const GROUP_MAX_ZOOM = 16;
/** Recalcular grupos en cada cuadro del zoom no aporta; basta con cada cuarto de nivel. */
const ZOOM_STEP = 0.25;

interface Entry {
  readonly marker: mapboxgl.Marker;
  item: FleetMarkerItem;
  look: string;
}

interface LeaderEntry {
  readonly lines: mapboxgl.Marker;
  readonly place: mapboxgl.Marker;
  look: string;
}

interface LayerState {
  readonly units: readonly FleetUnit[];
  readonly selectedId: string | null;
  readonly touch: boolean;
}

export interface FleetMarkerLayerOptions {
  /**
   * Geocercas: toda unidad queda en su punto, así que un grupo solo acerca. También deja
   * libres los niveles de abajo para los marcadores de lugar y calla la etiqueta que
   * taparía a otra unidad.
   */
  readonly fixedUnits?: boolean;
  /** Acomodo recién calculado, para que otra capa use las mismas posiciones. */
  readonly onLayout?: (items: readonly FleetMarkerItem[], zoom: number) => void;
}

/** Niveles que ocupan las líneas y los marcadores de lugar cuando las unidades son fijas. */
const FIXED_UNITS_Z_OFFSET = 2;

function toPoints(units: readonly FleetUnit[]): FleetPoint[] {
  return units.map((unit) => ({
    id: unit.id,
    lng: unit.position.longitude!,
    lat: unit.position.latitude!,
  }));
}

export function fleetBounds(units: readonly FleetUnit[]): mapboxgl.LngLatBounds {
  const bounds = new mapboxgl.LngLatBounds();
  for (const { lng, lat } of toPoints(units)) bounds.extend([lng, lat]);
  return bounds;
}

/** Margen del encuadre; se reduce en mapas chicos (celular con la lista abierta). */
export function fleetFramePadding(map: mapboxgl.Map): number {
  const { clientWidth, clientHeight } = map.getContainer();
  return Math.round(Math.min(72, clientWidth / 5, clientHeight / 4));
}

/** Marcadores y grupos sobre el mapa. Reutiliza los elementos para no perder el foco. */
export class FleetMarkerLayer {
  private readonly map: mapboxgl.Map;
  private readonly onSelect: ((vehicleId: string) => void) | null;
  private readonly onLeadersChange?: (visible: boolean) => void;
  private readonly options: FleetMarkerLayerOptions;
  private readonly entries = new Map<string, Entry>();
  /** Un trazo por lugar real, con una línea por cada marcador recorrido. */
  private readonly leaders = new Map<string, LeaderEntry>();
  private state: LayerState = { units: [], selectedId: null, touch: false };
  private fan: { ids: ReadonlySet<string>; zoom: number } | null = null;
  private layoutZoom = Number.NaN;
  private coveringTags: ReadonlySet<string> = new Set();

  constructor(
    map: mapboxgl.Map,
    /** `null`: las unidades solo se consultan; no reciben foco ni clics. */
    onSelect: ((vehicleId: string) => void) | null,
    /** Avisa cuando aparece el primer trazo al lugar real y cuando se va el último. */
    onLeadersChange?: (visible: boolean) => void,
    options: FleetMarkerLayerOptions = {},
  ) {
    this.map = map;
    this.onSelect = onSelect;
    this.onLeadersChange = onLeadersChange;
    this.options = options;
    map.on("zoom", this.handleZoom);
    map.on("zoomend", this.handleZoomEnd);
    map.on("click", this.handleMapClick);
  }

  update(state: LayerState): void {
    this.state = state;
    this.render();
  }

  destroy(): void {
    this.map.off("zoom", this.handleZoom);
    this.map.off("zoomend", this.handleZoomEnd);
    this.map.off("click", this.handleMapClick);
    this.entries.forEach(({ marker }) => marker.remove());
    this.entries.clear();
    this.leaders.forEach((leader) => this.removeLeader(leader));
    this.leaders.clear();
  }

  private readonly handleZoom = () => {
    if (Math.abs(this.map.getZoom() - this.layoutZoom) >= ZOOM_STEP) {
      this.render();
    }
  };

  private readonly handleZoomEnd = () => {
    if (this.fan && this.map.getZoom() < this.fan.zoom - 0.5) this.fan = null;
    this.render();
  };

  private readonly handleMapClick = () => {
    if (!this.fan) return;
    this.fan = null;
    this.render();
  };

  private render(): void {
    const { units, selectedId } = this.state;
    const byId = new Map(units.map((unit) => [unit.id, unit]));
    this.layoutZoom = this.map.getZoom();
    const items = layoutFleetMarkers(toPoints(units), this.layoutZoom, {
      selectedId,
      fannedIds: this.fan?.ids,
    });
    if (this.options.fixedUnits) {
      this.coveringTags = unitsWithCoveringTag(
        items,
        (id) => byId.get(id)!.name,
        this.layoutZoom,
        this.state.touch ? TOUCH_HALF_PX : UNIT_HALF_PX,
      );
    }
    const nextKeys = new Set(items.map((item) => item.key));

    // Si desaparece el elemento con foco, el foco pasa a donde quedó su primera unidad.
    let refocusId: string | null = null;
    this.entries.forEach((entry, key) => {
      if (nextKeys.has(key)) return;
      if (entry.marker.getElement() === document.activeElement) {
        refocusId = entry.item.memberIds[0];
      }
      entry.marker.remove();
      this.entries.delete(key);
    });

    for (const item of items) {
      const members = item.memberIds.map((id) => byId.get(id)!);
      this.place(item, members);
    }

    this.renderLeaders(items);
    this.options.onLayout?.(items, this.layoutZoom);

    if (refocusId) {
      for (const { item, marker } of this.entries.values()) {
        if (item.memberIds.includes(refocusId)) {
          marker.getElement().focus({ preventScroll: true });
          break;
        }
      }
    }
  }

  private removeLeader({ lines, place }: LeaderEntry): void {
    lines.remove();
    place.remove();
  }

  private renderLeaders(items: readonly FleetMarkerItem[]): void {
    const hadLeaders = this.leaders.size > 0;
    const places = new Map<string, FleetMarkerItem[]>();
    for (const item of items) {
      if (item.offset[0] === 0 && item.offset[1] === 0) continue;
      const key = `${item.lng},${item.lat}`;
      places.set(key, [...(places.get(key) ?? []), item]);
    }

    this.leaders.forEach((leader, key) => {
      if (places.has(key)) return;
      this.removeLeader(leader);
      this.leaders.delete(key);
    });

    places.forEach((moved, key) => {
      const offsets = moved.map((item) => item.offset);
      const look = JSON.stringify(offsets);
      const leader = this.leaders.get(key);
      if (!leader) {
        const pin = (element: HTMLElement) =>
          new mapboxgl.Marker({ element })
            .setLngLat([moved[0].lng, moved[0].lat])
            .addTo(this.map);
        this.leaders.set(key, {
          lines: pin(createFleetLeaderElement(offsets)),
          place: pin(createFleetPlaceElement()),
          look,
        });
      } else if (leader.look !== look) {
        leader.look = look;
        paintFleetLeader(leader.lines.getElement(), offsets);
      }
    });

    const hasLeaders = this.leaders.size > 0;
    if (hasLeaders !== hadLeaders) this.onLeadersChange?.(hasLeaders);
  }

  private place(item: FleetMarkerItem, members: FleetUnit[]): void {
    const isGroup = members.length > 1;
    const params = isGroup ? this.groupParams(members) : this.unitParams(members[0]);
    const look = JSON.stringify(params);
    const offset: [number, number] = [item.offset[0], item.offset[1]];
    let entry = this.entries.get(item.key);

    if (!entry) {
      const element = isGroup
        ? createFleetGroupMarkerElement(params as FleetGroupMarkerParams)
        : createFleetMarkerElement(params as FleetMarkerParams);
      const marker = new mapboxgl.Marker({ element, offset })
        .setLngLat([item.lng, item.lat])
        .addTo(this.map);
      entry = { marker, item, look };
      this.entries.set(item.key, entry);
      if (isGroup || this.onSelect) {
        this.listen(element, item.key);
      } else {
        element.setAttribute("role", "img");
        element.removeAttribute("tabindex");
        element.style.cursor = "default";
      }
    } else {
      entry.item = item;
      entry.marker.setLngLat([item.lng, item.lat]);
      entry.marker.setOffset(offset);
      if (entry.look !== look) {
        entry.look = look;
        const element = entry.marker.getElement();
        if (isGroup) {
          paintFleetGroupMarker(element, params as FleetGroupMarkerParams);
        } else {
          paintFleetMarker(element, params as FleetMarkerParams);
        }
      }
    }

    const isSelected = !isGroup && members[0].id === this.state.selectedId;
    const element = entry.marker.getElement();
    // Permite devolver el foco al marcador al cerrar la ficha.
    if (!isGroup) element.dataset.fleetMarkerUnit = members[0].id;
    // El 0 es de las líneas al lugar real y el 4, de su punto.
    const level = isSelected ? 3 : isGroup ? 2 : 1;
    element.style.zIndex = String(
      level + (this.options.fixedUnits ? FIXED_UNITS_Z_OFFSET : 0),
    );
    if (isSelected) element.setAttribute("aria-current", "true");
    else element.removeAttribute("aria-current");
  }

  private unitParams(unit: FleetUnit): FleetMarkerParams {
    const { signal } = unit;
    const isOnline =
      signal === "moving" || signal === "stopped" || signal === "online";
    return {
      status: isOnline ? "online" : signal === "stale" ? "stale" : "offline",
      movementStatus: signal === "moving" || signal === "stopped" ? signal : null,
      courseDeg: unit.courseDeg,
      label: fleetMarkerLabel(unit),
      unreadAlertCount: unit.alertCount,
      selected: unit.id === this.state.selectedId,
      tag: unit.name,
      tagAlwaysVisible:
        this.layoutZoom >= TAG_MIN_ZOOM && !this.coveringTags.has(unit.id),
      touch: this.state.touch,
    };
  }

  private groupParams(members: FleetUnit[]): FleetGroupMarkerParams {
    const copy = monitoringCopy.fleet;
    const withAlert = members.filter((unit) => unit.alertCount > 0).length;
    return {
      count: members.length,
      hasAlert: withAlert > 0,
      label: copy.groupLabel(members.length, withAlert),
      tag: copy.groupTag(members.length),
      touch: this.state.touch,
    };
  }

  private listen(element: HTMLElement, key: string): void {
    const activate = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      const memberIds = this.entries.get(key)?.item.memberIds ?? [];
      if (memberIds.length === 1) this.onSelect?.(memberIds[0]);
      else if (memberIds.length > 1) this.openGroup(memberIds);
    };
    element.addEventListener("click", activate);
    element.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") activate(event);
    });
  }

  /** Acerca hasta separar el grupo; si comparten lugar, los despliega alrededor. */
  private openGroup(memberIds: readonly string[]): void {
    const members = this.state.units.filter((u) => memberIds.includes(u.id));
    const camera = {
      padding: fleetFramePadding(this.map),
      maxZoom: GROUP_MAX_ZOOM,
    };
    const bounds = fleetBounds(members);
    const zoom = Math.max(
      this.map.cameraForBounds(bounds, camera)?.zoom ?? GROUP_MAX_ZOOM,
      this.map.getZoom(),
    );
    const staysTogether =
      !this.options.fixedUnits &&
      layoutFleetMarkers(toPoints(members), zoom).length === 1;
    this.fan = staysTogether ? { ids: new Set(memberIds), zoom } : null;
    this.map.easeTo({ center: bounds.getCenter(), zoom, duration: 600 });
    this.render();
  }
}

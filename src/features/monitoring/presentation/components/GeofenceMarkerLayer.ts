import mapboxgl from "mapbox-gl";
import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import type { FleetMarkerItem } from "../utils/layoutFleetMarkers";
import { layoutGeofenceMarkers } from "../utils/layoutGeofenceMarkers";
import {
  isUnderUnitGroup,
  layoutGeofenceNames,
} from "../utils/layoutGeofenceNames";
import { geofenceMarkerLabel } from "../utils/geofenceList";
import { fleetFramePadding } from "./FleetMarkerLayer";
import {
  createFleetLeaderElement,
  createFleetPlaceElement,
  createMapDecoration,
  paintFleetLeader,
} from "./FleetMapLeader";
import {
  createMapMarkerElement,
  MAP_TAG_CLASS,
  paintMapMarker,
  type MapMarkerLook,
} from "./FleetMapMarker";
import {
  GEOFENCE_WARNING_SVG,
  geofenceGroupSvg,
  geofenceOutlinedGlyphSvg,
} from "./geofenceGlyphs";

const GROUP_MAX_ZOOM = 16;
const PLACE_SIZE_PX = 28;
const GROUP_SIZE_PX = 32;
const TOUCH_TARGET_PX = 44;
const TAG_GAP_PX = 4;
/** Alto de una etiqueta con su separación, para apilar las de un mismo grupo. */
const TAG_STEP_PX = 24;

/** De abajo hacia arriba. El 3 y el 4 son de las unidades (`fixedUnits`). */
const Z = { leader: "0", place: "1", selected: "2", name: "5", point: "6" };
/** Bajo un grupo de unidades el punto no tapa su número; la línea ya llega hasta ahí. */
const POINT_UNDER_GROUP_Z = Z.place;

interface Entry {
  readonly marker: mapboxgl.Marker;
  item: FleetMarkerItem;
  look: string;
}

interface Leader {
  readonly line: mapboxgl.Marker;
  readonly point: mapboxgl.Marker;
}

export interface GeofenceMarkerState {
  readonly geofences: readonly Geofence[];
  readonly selectedId: string | null;
  readonly touch: boolean;
  /** Sin nombres a la vista: el de la elegida ya está en su ficha. */
  readonly hideNames: boolean;
  /** Acomodo ya calculado de las unidades: los lugares se apartan de ellas. */
  readonly unitItems: readonly FleetMarkerItem[];
  readonly unitNameOf: (vehicleId: string) => string;
  readonly zoom: number;
  /** Las que se cruzan con el círculo en edición: su nombre lleva triángulo y va siempre. */
  readonly crossingIds: ReadonlySet<string>;
  /** Creando o editando: un clic en un lugar pone el punto, no abre su ficha. */
  readonly inert: boolean;
}

export function toGeofencePoint(geofence: Geofence) {
  return {
    id: geofence.id,
    lng: geofence.longitude,
    lat: geofence.latitude,
    radiusM: geofence.radiusM,
  };
}

/** Marcadores y grupos de lugares. Reutiliza los elementos para no perder el foco. */
export class GeofenceMarkerLayer {
  private readonly map: mapboxgl.Map;
  private readonly onSelect: (geofenceId: string) => void;
  private readonly onLeadersChange: (visible: boolean) => void;
  private readonly entries = new Map<string, Entry>();
  private readonly leaders = new Map<string, Leader>();
  private readonly crossingNames = new Map<string, mapboxgl.Marker>();
  private name: { marker: mapboxgl.Marker; text: string } | null = null;
  private state: GeofenceMarkerState | null = null;

  constructor(
    map: mapboxgl.Map,
    onSelect: (geofenceId: string) => void,
    /** Avisa cuando aparece la primera línea al punto real y cuando se va la última. */
    onLeadersChange: (visible: boolean) => void,
  ) {
    this.map = map;
    this.onSelect = onSelect;
    this.onLeadersChange = onLeadersChange;
  }

  update(state: GeofenceMarkerState): void {
    this.state = state;
    const { geofences, selectedId, unitItems, zoom } = state;
    const byId = new Map(geofences.map((g) => [g.id, g]));
    const items = layoutGeofenceMarkers(
      geofences.map(toGeofencePoint),
      unitItems,
      zoom,
    );
    const names = layoutGeofenceNames({
      items,
      nameOf: (id) => byId.get(id)!.name,
      selectedId,
      unitItems,
      unitNameOf: state.unitNameOf,
      zoom,
      markerHalf: (state.touch ? TOUCH_TARGET_PX : PLACE_SIZE_PX) / 2,
    });
    const nextKeys = new Set(items.map((item) => item.key));

    // Si desaparece el elemento con foco, el foco pasa a donde quedó su primer lugar.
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
      this.place(
        item,
        item.memberIds.map((id) => byId.get(id)!),
        names,
      );
    }
    this.renderLeaders(items);
    this.renderSelectedName(items, byId);
    this.renderCrossingNames(items, byId);

    if (refocusId) {
      for (const { item, marker } of this.entries.values()) {
        if (item.memberIds.includes(refocusId)) {
          marker.getElement().focus({ preventScroll: true });
          break;
        }
      }
    }
  }

  destroy(): void {
    this.entries.forEach(({ marker }) => marker.remove());
    this.entries.clear();
    this.leaders.forEach((leader) => this.removeLeader(leader));
    this.leaders.clear();
    this.name?.marker.remove();
    this.name = null;
    this.crossingNames.forEach((marker) => marker.remove());
    this.crossingNames.clear();
  }

  private place(
    item: FleetMarkerItem,
    members: Geofence[],
    names: ReadonlySet<string>,
  ): void {
    const isGroup = members.length > 1;
    const isSelected = members.some((g) => g.id === this.state!.selectedId);
    const look = isGroup
      ? this.groupLook(members)
      : this.placeLook(members[0], isSelected, names.has(members[0].id));
    const lookKey = JSON.stringify(look);
    const offset: [number, number] = [item.offset[0], item.offset[1]];
    let entry = this.entries.get(item.key);

    if (!entry) {
      const element = createMapMarkerElement("geofence-map-marker");
      paintMapMarker(element, look);
      const marker = new mapboxgl.Marker({ element, offset })
        .setLngLat([item.lng, item.lat])
        .addTo(this.map);
      entry = { marker, item, look: lookKey };
      this.entries.set(item.key, entry);
      this.listen(element, item.key);
    } else {
      entry.item = item;
      entry.marker.setLngLat([item.lng, item.lat]);
      entry.marker.setOffset(offset);
      if (entry.look !== lookKey) {
        entry.look = lookKey;
        paintMapMarker(entry.marker.getElement(), look);
      }
    }

    const element = entry.marker.getElement();
    // Permite devolver el foco al marcador al cerrar la ficha.
    if (!isGroup) {
      element.dataset.geofenceMarker = members[0].id;
      const { inert } = this.state!;
      element.setAttribute("role", inert ? "img" : "button");
      element.style.cursor = inert ? "default" : "";
      if (inert) element.removeAttribute("tabindex");
      else element.tabIndex = 0;
    }
    element.style.zIndex = isSelected ? Z.selected : Z.place;
    if (isSelected) element.setAttribute("aria-current", "true");
    else element.removeAttribute("aria-current");
  }

  private placeLook(
    geofence: Geofence,
    isSelected: boolean,
    isNameVisible: boolean,
  ): MapMarkerLook {
    const hasOwnName = isSelected || this.state!.crossingIds.has(geofence.id);
    return {
      svg: geofenceOutlinedGlyphSvg(geofence.type),
      glyph: geofence.type,
      size: PLACE_SIZE_PX,
      label: geofenceMarkerLabel(geofence),
      // El de la elegida y el de las que se cruzan van en su marcador, sobre las unidades.
      tag: hasOwnName ? undefined : geofence.name,
      tagAlwaysVisible: isNameVisible && !this.state!.hideNames,
      tagPlacement: "below",
      touch: this.state!.touch,
    };
  }

  private groupLook(members: readonly Geofence[]): MapMarkerLook {
    const copy = monitoringCopy.geofences;
    const isSelected = members.some((g) => g.id === this.state!.selectedId);
    return {
      svg: geofenceGroupSvg(members.length),
      glyph: "place-group",
      size: GROUP_SIZE_PX,
      label: copy.groupLabel(members.length),
      tag: isSelected ? undefined : copy.groupTag(members.length),
      tagPlacement: "below",
      touch: this.state!.touch,
    };
  }

  private renderSelectedName(
    items: readonly FleetMarkerItem[],
    byId: ReadonlyMap<string, Geofence>,
  ): void {
    const { selectedId, touch, hideNames } = this.state!;
    const item = items.find((i) => i.memberIds.includes(selectedId ?? ""));
    const text = item && !hideNames ? byId.get(selectedId!)!.name : null;
    if (this.name && this.name.text !== text) {
      this.name.marker.remove();
      this.name = null;
    }
    if (!item || text == null) return;

    const size = item.memberIds.length > 1 ? GROUP_SIZE_PX : PLACE_SIZE_PX;
    const half = (touch ? TOUCH_TARGET_PX : size) / 2;
    const offset: [number, number] = [
      item.offset[0],
      item.offset[1] + half + TAG_GAP_PX,
    ];
    if (!this.name) {
      const element = createMapDecoration("geofence-map-name", Z.name);
      const tag = document.createElement("span");
      tag.className = `${MAP_TAG_CLASS} left-0 top-0 -translate-x-1/2`;
      tag.textContent = text;
      element.append(tag);
      this.name = {
        text,
        marker: new mapboxgl.Marker({ element, offset })
          .setLngLat([item.lng, item.lat])
          .addTo(this.map),
      };
      return;
    }
    this.name.marker.setLngLat([item.lng, item.lat]);
    this.name.marker.setOffset(offset);
  }

  /** Encima del marcador; si dos comparten grupo, una sobre otra. */
  private renderCrossingNames(
    items: readonly FleetMarkerItem[],
    byId: ReadonlyMap<string, Geofence>,
  ): void {
    const { crossingIds } = this.state!;
    this.crossingNames.forEach((marker, id) => {
      if (crossingIds.has(id) && byId.has(id)) return;
      marker.remove();
      this.crossingNames.delete(id);
    });
    for (const item of items) {
      const isGroup = item.memberIds.length > 1;
      const half = (isGroup ? GROUP_SIZE_PX : PLACE_SIZE_PX) / 2;
      const crossing = item.memberIds.filter((id) => crossingIds.has(id));
      crossing.forEach((id, i) => {
        const offset: [number, number] = [
          item.offset[0],
          item.offset[1] - half - TAG_GAP_PX - i * TAG_STEP_PX,
        ];
        const marker = this.crossingNames.get(id);
        if (marker) {
          marker.setLngLat([item.lng, item.lat]);
          marker.setOffset(offset);
          return;
        }
        const element = createMapDecoration("geofence-map-crossing", Z.name);
        const tag = document.createElement("span");
        tag.className = `${MAP_TAG_CLASS} left-0 top-0 flex -translate-x-1/2 -translate-y-full items-center gap-1 text-warning-soft-foreground!`;
        tag.innerHTML = GEOFENCE_WARNING_SVG;
        tag.append(byId.get(id)!.name);
        element.append(tag);
        this.crossingNames.set(
          id,
          new mapboxgl.Marker({ element, offset })
            .setLngLat([item.lng, item.lat])
            .addTo(this.map),
        );
      });
    }
  }

  private removeLeader({ line, point }: Leader): void {
    line.remove();
    point.remove();
  }

  private renderLeaders(items: readonly FleetMarkerItem[]): void {
    const { unitItems, zoom } = this.state!;
    const hadLeaders = this.leaders.size > 0;
    const moved = new Map(
      items
        .filter(({ offset }) => offset[0] !== 0 || offset[1] !== 0)
        .map((item) => [item.key, item]),
    );
    this.leaders.forEach((leader, key) => {
      if (moved.has(key)) return;
      this.removeLeader(leader);
      this.leaders.delete(key);
    });
    moved.forEach((item, key) => {
      const at: [number, number] = [item.lng, item.lat];
      const pointZ = isUnderUnitGroup(item, unitItems, zoom)
        ? POINT_UNDER_GROUP_Z
        : Z.point;
      const leader = this.leaders.get(key);
      if (leader) {
        leader.line.setLngLat(at);
        leader.point.setLngLat(at);
        leader.point.getElement().style.zIndex = pointZ;
        paintFleetLeader(leader.line.getElement(), [item.offset]);
        return;
      }
      const pin = (element: HTMLElement) =>
        new mapboxgl.Marker({ element }).setLngLat(at).addTo(this.map);
      this.leaders.set(key, {
        line: pin(createFleetLeaderElement([item.offset])),
        // Encima de la unidad que hizo mover al lugar, que casi siempre lo taparía.
        point: pin(createFleetPlaceElement(pointZ)),
      });
    });
    const hasLeaders = this.leaders.size > 0;
    if (hasLeaders !== hadLeaders) this.onLeadersChange(hasLeaders);
  }

  private listen(element: HTMLElement, key: string): void {
    const activate = (event: Event) => {
      const memberIds = this.entries.get(key)?.item.memberIds ?? [];
      // Sin detenerlo, el clic llega al mapa y pone el punto.
      if (memberIds.length === 1 && this.state!.inert) return;
      event.preventDefault();
      event.stopPropagation();
      if (memberIds.length === 1) this.onSelect(memberIds[0]);
      else if (memberIds.length > 1) this.openGroup(memberIds);
    };
    element.addEventListener("click", activate);
    element.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") activate(event);
    });
  }

  /** Acerca hasta separar el grupo. */
  private openGroup(memberIds: readonly string[]): void {
    const bounds = new mapboxgl.LngLatBounds();
    for (const g of this.state!.geofences) {
      if (memberIds.includes(g.id)) bounds.extend([g.longitude, g.latitude]);
    }
    const camera = this.map.cameraForBounds(bounds, {
      padding: fleetFramePadding(this.map),
      maxZoom: GROUP_MAX_ZOOM,
    });
    this.map.easeTo({
      center: bounds.getCenter(),
      zoom: Math.max(camera?.zoom ?? GROUP_MAX_ZOOM, this.map.getZoom()),
      duration: 600,
    });
  }
}

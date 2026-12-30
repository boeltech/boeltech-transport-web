import type { GpsMovementStatusType, GpsPositionStatusType } from "../../domain";
import type { FleetUnitSignal } from "../utils/fleetUnits";
import {
  FLEET_ALERT_BADGE_SVG,
  fleetGlyphSvg,
  fleetGroupSvg,
  fleetOutlinedGlyphSvg,
} from "./fleetGlyphs";

const MARKER_CLASS =
  "group/marker flex cursor-pointer items-center justify-center outline-none";
const GLYPH_CLASS =
  "block overflow-visible motion-safe:transition-transform group-hover/marker:scale-[1.14]";
/** Foco cuadrado (la selección es circular): ring + franja card + filo foreground. */
const FOCUS_CLASS =
  "pointer-events-none absolute hidden rounded-lg border-[2.5px] border-ring group-focus-visible/marker:block shadow-[0_0_0_2px_var(--card),0_0_0_3px_var(--foreground),inset_0_0_0_2px_var(--card),inset_0_0_0_3px_var(--foreground)]";
export const MAP_TAG_CLASS =
  "pointer-events-none absolute whitespace-nowrap rounded-sm border border-foreground bg-card px-1.5 font-sans text-xs font-semibold leading-[18px] text-foreground";
/** Con foco se separa 8 px más, para no tapar el anillo. */
const TAG_PLACEMENT_CLASS = {
  right:
    "left-full top-1/2 ml-1.5 group-focus-visible/marker:ml-3.5 -translate-y-1/2",
  below:
    "left-1/2 top-full mt-1 group-focus-visible/marker:mt-3 -translate-x-1/2",
};
const TAG_ON_DEMAND_CLASS =
  "hidden group-hover/marker:block group-focus-visible/marker:block";

const TOUCH_TARGET_PX = 44;

export interface MapMarkerLook {
  readonly svg: string;
  readonly glyph: string;
  readonly size: number;
  readonly label: string;
  readonly tag?: string;
  readonly tagAlwaysVisible?: boolean;
  readonly tagPlacement?: keyof typeof TAG_PLACEMENT_CLASS;
  readonly touch?: boolean;
}

/** Repinta sin reemplazar el elemento: conserva el foco y los eventos. */
export function paintMapMarker(el: HTMLElement, look: MapMarkerLook): void {
  const box = look.touch ? Math.max(TOUCH_TARGET_PX, look.size) : look.size;
  el.style.width = `${box}px`;
  el.style.height = `${box}px`;
  el.setAttribute("aria-label", look.label);

  const template = document.createElement("div");
  template.innerHTML = `<svg width="${look.size}" height="${look.size}" viewBox="0 0 ${look.size} ${look.size}" aria-hidden="true" class="${GLYPH_CLASS}" data-fleet-marker-glyph="${look.glyph}">${look.svg}</svg>`;

  const focus = document.createElement("span");
  focus.className = FOCUS_CLASS;
  const focusSize = `${look.size + 14}px`;
  focus.style.width = focusSize;
  focus.style.height = focusSize;
  focus.setAttribute("aria-hidden", "true");

  const children: Node[] = [...Array.from(template.childNodes), focus];
  if (look.tag) {
    const tag = document.createElement("span");
    const tagClass = `${MAP_TAG_CLASS} ${TAG_PLACEMENT_CLASS[look.tagPlacement ?? "right"]}`;
    tag.className = look.tagAlwaysVisible
      ? tagClass
      : `${tagClass} ${TAG_ON_DEMAND_CLASS}`;
    tag.dataset.fleetMarkerTag = look.tagAlwaysVisible ? "always" : "on-demand";
    tag.setAttribute("aria-hidden", "true");
    tag.textContent = look.tag;
    children.push(tag);
  }
  el.replaceChildren(...children);
}

export function createMapMarkerElement(name: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = `${name} ${MARKER_CLASS}`;
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  return el;
}

export interface FleetMarkerParams {
  status: GpsPositionStatusType;
  courseDeg: number | null;
  /** Nombre accesible. */
  label: string;
  /** CA-47 — insignia si hay alertas sin leer. */
  unreadAlertCount?: number;
  /**
   * Sin este dato (mini-mapa del viaje) la unidad en línea se dibuja como camión con su
   * rumbo; con `null` se dibuja sin girar, porque no se sabe si avanza.
   */
  movementStatus?: GpsMovementStatusType | null;
  selected?: boolean;
  /** Número de unidad junto a la forma. */
  tag?: string;
  tagAlwaysVisible?: boolean;
  /** Área táctil de 44 px. */
  touch?: boolean;
}

function resolveSignal(params: FleetMarkerParams): FleetUnitSignal {
  if (params.status !== "online") return params.status;
  if (params.movementStatus === undefined) return "moving";
  return params.movementStatus ?? "online";
}

const GLYPH_NAME: Record<FleetUnitSignal, string> = {
  moving: "truck",
  online: "truck",
  stopped: "stopped",
  stale: "stale",
  offline: "offline",
  waiting: "waiting",
};

function unitLook(params: FleetMarkerParams): MapMarkerLook {
  const signal = resolveSignal(params);
  const course = signal === "moving" ? params.courseDeg : null;
  const badge = (x: number, y: number) =>
    (params.unreadAlertCount ?? 0) > 0
      ? `<g transform="translate(${x} ${y})" data-fleet-marker-badge="unread">${FLEET_ALERT_BADGE_SVG}</g>`
      : "";
  const common = {
    glyph: GLYPH_NAME[signal],
    label: params.label,
    tag: params.tag,
    tagAlwaysVisible: params.selected || params.tagAlwaysVisible,
    touch: params.touch,
  };

  if (params.selected) {
    return {
      ...common,
      size: 42,
      svg: `<circle cx="21" cy="21" r="21" fill="var(--foreground)"/><circle cx="21" cy="21" r="20" fill="var(--card)"/><circle cx="21" cy="21" r="16.5" fill="var(--card)" stroke="var(--primary)" stroke-width="3"/><g transform="translate(21 21) scale(.86) translate(-14 -14)">${fleetGlyphSvg(signal, course)}</g>${badge(37, 7)}`,
    };
  }
  return {
    ...common,
    size: 28,
    svg: `${fleetOutlinedGlyphSvg(signal, course)}${badge(25, 4)}`,
  };
}

export function paintFleetMarker(
  el: HTMLElement,
  params: FleetMarkerParams,
): void {
  paintMapMarker(el, unitLook(params));
}

/** Marcador de unidad compartido (flota + TripGpsMiniMap). */
export function createFleetMarkerElement(
  params: FleetMarkerParams,
): HTMLDivElement {
  const el = createMapMarkerElement("fleet-map-marker");
  paintFleetMarker(el, params);
  return el;
}

export interface FleetGroupMarkerParams {
  count: number;
  hasAlert: boolean;
  label: string;
  tag: string;
  touch?: boolean;
}

export function paintFleetGroupMarker(
  el: HTMLElement,
  { count, hasAlert, label, tag, touch }: FleetGroupMarkerParams,
): void {
  paintMapMarker(el, {
    svg: fleetGroupSvg(count, hasAlert),
    glyph: "group",
    size: 36,
    label,
    tag,
    touch,
  });
}

export function createFleetGroupMarkerElement(
  params: FleetGroupMarkerParams,
): HTMLDivElement {
  const el = createMapMarkerElement("fleet-map-marker");
  paintFleetGroupMarker(el, params);
  return el;
}

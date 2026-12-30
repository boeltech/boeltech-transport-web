import { toPixel, type FleetMarkerItem } from "./layoutFleetMarkers";

const NAMES_MIN_ZOOM = 13;
/** Ancho aproximado de la etiqueta de 12 px; no hace falta medir en el DOM. */
const CHAR_PX = 7;
const TAG_PADDING_PX = 14;
const TAG_HEIGHT_PX = 20;
const TAG_GAP_PX = 4;
const MARKER_HALF_PX = 16;
const GROUP_HALF_PX = 18;

type Box = readonly [left: number, top: number, right: number, bottom: number];

function overlaps(a: Box, b: Box): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

function tagWidth(text: string): number {
  return text.length * CHAR_PX + TAG_PADDING_PX;
}

export interface GeofenceNamesInput {
  readonly items: readonly FleetMarkerItem[];
  readonly nameOf: (geofenceId: string) => string;
  readonly selectedId: string | null;
  readonly unitItems: readonly FleetMarkerItem[];
  readonly unitNameOf: (vehicleId: string) => string;
  readonly zoom: number;
  /** Mitad del alto del marcador: en celular su área táctil es mayor. */
  readonly markerHalf: number;
}

/** Lugares cuyo nombre cabe sin chocar. El de la elegida va siempre y se aparta primero. */
export function layoutGeofenceNames({
  items,
  nameOf,
  selectedId,
  unitItems,
  unitNameOf,
  zoom,
  markerHalf,
}: GeofenceNamesInput): Set<string> {
  const shown = new Set<string>();
  if (zoom < NAMES_MIN_ZOOM) return shown;

  const center = (item: FleetMarkerItem) => {
    const [x, y] = toPixel(item, zoom);
    return [x + item.offset[0], y + item.offset[1]] as const;
  };
  const taken: Array<{ key: string | null; box: Box }> = [];
  for (const item of items) {
    const [x, y] = center(item);
    const half = item.memberIds.length > 1 ? GROUP_HALF_PX : MARKER_HALF_PX;
    taken.push({ key: item.key, box: [x - half, y - half, x + half, y + half] });
  }
  for (const item of unitItems) {
    const [x, y] = center(item);
    const isGroup = item.memberIds.length > 1;
    const half = isGroup ? GROUP_HALF_PX : MARKER_HALF_PX;
    taken.push({ key: null, box: [x - half, y - half, x + half, y + half] });
    if (!isGroup) {
      const width = tagWidth(unitNameOf(item.memberIds[0]));
      const top = y - TAG_HEIGHT_PX / 2;
      taken.push({
        key: null,
        box: [x + half, top, x + half + width, top + TAG_HEIGHT_PX],
      });
    }
  }

  const isSelected = (item: FleetMarkerItem) =>
    selectedId != null && item.memberIds.includes(selectedId);
  const ordered = [
    ...items.filter(isSelected),
    ...items.filter((item) => !isSelected(item)),
  ];
  for (const item of ordered) {
    const selected = isSelected(item);
    if (item.memberIds.length > 1 && !selected) continue;
    const id = selected ? selectedId! : item.memberIds[0];
    const [x, y] = center(item);
    const width = tagWidth(nameOf(id));
    const top = y + markerHalf + TAG_GAP_PX;
    const box: Box = [x - width / 2, top, x + width / 2, top + TAG_HEIGHT_PX];
    const collides = taken.some(
      (other) => other.key !== item.key && overlaps(other.box, box),
    );
    if (collides && !selected) continue;
    shown.add(id);
    taken.push({ key: null, box });
  }
  return shown;
}

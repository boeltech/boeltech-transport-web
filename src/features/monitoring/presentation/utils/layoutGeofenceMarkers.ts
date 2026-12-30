import { isCircleVisible, PIXEL_TOLERANCE } from "./geofenceGeometry";
import {
  FLEET_GROUP_RADIUS_PX,
  layoutFleetMarkers,
  toPixel,
  type FleetMarkerItem,
} from "./layoutFleetMarkers";

export interface GeofencePoint {
  readonly id: string;
  readonly lng: number;
  readonly lat: number;
  readonly radiusM: number;
}

type Pixel = readonly [number, number];

/** Orden firmado: izquierda, derecha, arriba, abajo. */
const SIDES: readonly Pixel[] = [
  [-FLEET_GROUP_RADIUS_PX, 0],
  [FLEET_GROUP_RADIUS_PX, 0],
  [0, -FLEET_GROUP_RADIUS_PX],
  [0, FLEET_GROUP_RADIUS_PX],
];

function nearestDistance([x, y]: Pixel, others: readonly Pixel[]): number {
  return Math.min(...others.map(([ox, oy]) => Math.hypot(x - ox, y - oy)));
}

function isFree(point: Pixel, others: readonly Pixel[]): boolean {
  return (
    nearestDistance(point, others) >= FLEET_GROUP_RADIUS_PX - PIXEL_TOLERANCE
  );
}

/** El primer lado libre; si no hay, el que deje más lejos a su vecino más cercano. */
function pickSide([x, y]: Pixel, taken: readonly Pixel[]): Pixel {
  const moved = (side: Pixel): Pixel => [x + side[0], y + side[1]];
  const free = SIDES.find((side) => isFree(moved(side), taken));
  if (free) return free;
  return SIDES.reduce((best, side) =>
    nearestDistance(moved(side), taken) >
    nearestDistance(moved(best), taken) + PIXEL_TOLERANCE
      ? side
      : best,
  );
}

/**
 * Lugares y grupos de lugares frente a las unidades, que nunca se mueven. Con el círculo a
 * la vista el lugar queda en su centro; sin él, si queda a menos de 44 px de una unidad, se
 * recorre 44 px. Depende del zoom y no del centro: arrastrar el mapa no cambia nada.
 */
export function layoutGeofenceMarkers(
  places: readonly GeofencePoint[],
  unitItems: readonly FleetMarkerItem[],
  zoom: number,
): FleetMarkerItem[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  const units = unitItems.map((item) => toPixel(item, zoom));
  const items = layoutFleetMarkers(places, zoom)
    .map((item) => ({ item, pixel: toPixel(item, zoom) }))
    // `memberIds` viene ordenado: el primero es el id menor del grupo.
    .sort((a, b) => (a.item.memberIds[0] < b.item.memberIds[0] ? -1 : 1));

  const staysPut = ({ item, pixel }: (typeof items)[number]) =>
    isFree(pixel, units) ||
    item.memberIds.some((id) => isCircleVisible(byId.get(id)!, zoom));

  const fixed = items.filter(staysPut);
  const taken = [...units, ...fixed.map(({ pixel }) => pixel)];
  const moved = items
    .filter((entry) => !staysPut(entry))
    .map(({ item, pixel }) => {
      const offset = pickSide(pixel, taken);
      taken.push([pixel[0] + offset[0], pixel[1] + offset[1]]);
      return { ...item, offset };
    });
  return [...fixed.map(({ item }) => item), ...moved];
}

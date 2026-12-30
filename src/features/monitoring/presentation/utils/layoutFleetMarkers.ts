/**
 * Agrupa marcadores por distancia en píxeles. Depende del zoom y no del centro, así que
 * mover el mapa no cambia los grupos.
 */

/** Un grupo mide 36 px; con 44 px dos vecinos nunca quedan encimados. */
export const FLEET_GROUP_RADIUS_PX = 44;
const COVERED_BY_SELECTED_PX = 28;
const FAN_MIN_RADIUS_PX = 34;
const FAN_ARC_PX = 40;
const TILE_SIZE = 512;

export interface FleetPoint {
  readonly id: string;
  readonly lng: number;
  readonly lat: number;
}

export interface FleetMarkerItem {
  /** Estable mientras no cambien los miembros: permite reutilizar el elemento y su foco. */
  readonly key: string;
  readonly memberIds: readonly string[];
  readonly lng: number;
  readonly lat: number;
  readonly offset: readonly [number, number];
}

type Pixel = readonly [number, number];

export function toPixel({ lng, lat }: { lng: number; lat: number }, zoom: number): Pixel {
  const world = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [
    ((lng + 180) / 360) * world,
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world,
  ];
}

function distance(a: Pixel, b: Pixel): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function unitItem(
  point: FleetPoint,
  offset: readonly [number, number] = [0, 0],
): FleetMarkerItem {
  return {
    key: `unit:${point.id}`,
    memberIds: [point.id],
    lng: point.lng,
    lat: point.lat,
    offset,
  };
}

export function layoutFleetMarkers(
  points: readonly FleetPoint[],
  zoom: number,
  options: {
    selectedId?: string | null;
    /** Grupo abierto cuyos miembros comparten lugar: se despliegan alrededor. */
    fannedIds?: ReadonlySet<string>;
  } = {},
): FleetMarkerItem[] {
  const { selectedId = null, fannedIds } = options;
  const items: FleetMarkerItem[] = [];
  const fanned = points.filter((p) => fannedIds?.has(p.id));
  const selected = points.find((p) => p.id === selectedId);

  const fanRadius = Math.max(
    FAN_MIN_RADIUS_PX,
    (fanned.length * FAN_ARC_PX) / (2 * Math.PI),
  );
  fanned.forEach((point, index) => {
    const angle = (index / fanned.length) * 2 * Math.PI - Math.PI / 2;
    items.push(
      unitItem(point, [
        Math.round(Math.cos(angle) * fanRadius),
        Math.round(Math.sin(angle) * fanRadius),
      ]),
    );
  });

  if (selected && !fannedIds?.has(selected.id)) items.push(unitItem(selected));

  const pending = points
    .filter((p) => p.id !== selectedId && !fannedIds?.has(p.id))
    .map((point) => ({ point, pixel: toPixel(point, zoom) }))
    .sort((a, b) => a.point.id.localeCompare(b.point.id));

  while (pending.length > 0) {
    const seed = pending.shift()!;
    const members = [seed.point];
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (distance(seed.pixel, pending[i].pixel) <= FLEET_GROUP_RADIUS_PX) {
        members.push(pending[i].point);
        pending.splice(i, 1);
      }
    }
    const memberIds = members.map((m) => m.id).sort();
    const item: FleetMarkerItem =
      members.length === 1
        ? unitItem(seed.point)
        : {
            key: `group:${memberIds.join("|")}`,
            memberIds,
            lng: average(members.map((m) => m.lng)),
            lat: average(members.map((m) => m.lat)),
            offset: [0, 0],
          };
    // La seleccionada va encima: lo que tape por completo se recorre para poder elegirlo.
    const covered =
      selected != null &&
      distance(toPixel(item, zoom), toPixel(selected, zoom)) <
        COVERED_BY_SELECTED_PX;
    items.push(
      covered ? { ...item, offset: [0, FLEET_GROUP_RADIUS_PX] } : item,
    );
  }

  return items;
}

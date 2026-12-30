/** Geometría para dibujar. En qué lugar está una unidad lo decide siempre el servidor. */

/** Mismo radio terrestre que usa la API al medir. */
const EARTH_RADIUS_M = 6_371_000;
const TILE_SIZE = 512;
const RAD = Math.PI / 180;
const CIRCLE_SIDES = 128;

/** Bajo este diámetro el círculo no se dibuja: queda solo el marcador. */
export const CIRCLE_MIN_DIAMETER_PX = 48;
export const PIXEL_TOLERANCE = 0.01;

export interface CircleShape {
  readonly lng: number;
  readonly lat: number;
  readonly radiusM: number;
}

export function circleDiameterPx(circle: CircleShape, zoom: number): number {
  const worldPx = TILE_SIZE * 2 ** zoom;
  const metersPerWorld =
    2 * Math.PI * EARTH_RADIUS_M * Math.cos(circle.lat * RAD);
  return ((2 * circle.radiusM) / metersPerWorld) * worldPx;
}

export function isCircleVisible(circle: CircleShape, zoom: number): boolean {
  return (
    circleDiameterPx(circle, zoom) >= CIRCLE_MIN_DIAMETER_PX - PIXEL_TOLERANCE
  );
}

/** Anillo cerrado de 128 lados, en [longitud, latitud]. */
export function circleRing({
  lng,
  lat,
  radiusM,
}: CircleShape): [number, number][] {
  const angular = radiusM / EARTH_RADIUS_M;
  const sinLat = Math.sin(lat * RAD);
  const cosLat = Math.cos(lat * RAD);
  const ring = Array.from({ length: CIRCLE_SIDES }, (_, i) => {
    const bearing = (i / CIRCLE_SIDES) * 2 * Math.PI;
    const pointLat = Math.asin(
      sinLat * Math.cos(angular) +
        cosLat * Math.sin(angular) * Math.cos(bearing),
    );
    const deltaLng = Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * cosLat,
      Math.cos(angular) - sinLat * Math.sin(pointLat),
    );
    return [lng + deltaLng / RAD, pointLat / RAD] as [number, number];
  });
  return [...ring, ring[0]];
}

function distanceM(a: CircleShape, b: CircleShape): number {
  const sinLat = Math.sin(((b.lat - a.lat) * RAD) / 2);
  const sinLng = Math.sin(((b.lng - a.lng) * RAD) / 2);
  const h =
    sinLat ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * sinLng ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Círculos con un área en común, del más cercano al más lejano. Tocarse no cuenta. */
export function crossingCircles<T extends CircleShape>(
  circle: CircleShape,
  others: readonly T[],
): T[] {
  return others
    .map((other) => ({ other, distance: distanceM(circle, other) }))
    .filter(({ other, distance }) => distance < circle.radiusM + other.radiusM)
    .sort((a, b) => a.distance - b.distance)
    .map(({ other }) => other);
}

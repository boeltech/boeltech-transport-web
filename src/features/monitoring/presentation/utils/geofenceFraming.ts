import { circleDiameterPx, type CircleShape } from "./geofenceGeometry";
import { toPixel } from "./layoutFleetMarkers";

/** Lugar de la leyenda fija (`left-4 bottom-11`), en la esquina inferior izquierda. */
const LEGEND_LEFT_PX = 16;
const LEGEND_BOTTOM_PX = 44;
/** Con todos sus renglones: crece al llegar las unidades, después del primer encuadre. */
const LEGEND_FULL_WIDTH_PX = 300;
const LEGEND_FULL_HEIGHT_PX = 146;
const LEGEND_GAP_PX = 16;
/** Trazo del círculo y un respiro. */
const EDGE_PX = 8;
/** Mitad de un marcador de lugar o de grupo, con su contorno. */
const MARKER_PX = 20;

/** Tamaño del mapa y margen con que se encuadra. */
export interface MapFrame {
  readonly width: number;
  readonly height: number;
  readonly padding: number;
}

/** Esquina que ocupa la leyenda: de la orilla a `right` y de `top` hacia abajo. */
export interface LegendCorner {
  readonly right: number;
  readonly top: number;
}

export interface FramePadding {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export function legendCorner(
  mapHeight: number,
  legend?: { readonly offsetWidth: number; readonly offsetHeight: number } | null,
): LegendCorner {
  const width = Math.max(legend?.offsetWidth ?? 0, LEGEND_FULL_WIDTH_PX);
  const height = Math.max(legend?.offsetHeight ?? 0, LEGEND_FULL_HEIGHT_PX);
  return {
    right: LEGEND_LEFT_PX + width,
    top: mapHeight - LEGEND_BOTTOM_PX - height,
  };
}

/** `reach`: radio del círculo o mitad del marcador, en píxeles. */
export function touchesLegend(
  x: number,
  y: number,
  reach: number,
  { right, top }: LegendCorner,
): boolean {
  const distance = Math.hypot(Math.max(0, x - right), Math.max(0, top - y));
  return distance < reach + EDGE_PX;
}

/** El margen de siempre; si la leyenda taparía algo, abajo se deja libre su alto. */
function padAround(
  { height, padding }: MapFrame,
  legend: LegendCorner | null,
  isCovered: boolean,
): FramePadding {
  const above = legend && isCovered ? height - legend.top + LEGEND_GAP_PX : 0;
  return {
    top: padding,
    right: padding,
    bottom: Math.max(padding, Math.min(above, Math.round(height / 2))),
    left: padding,
  };
}

/** Margen para que un círculo quede completo y fuera de la leyenda. */
export function circleFramePadding(
  frame: MapFrame,
  circle: CircleShape,
  maxZoom: number,
  legend: LegendCorner | null,
): FramePadding {
  const { width, height, padding } = frame;
  const diameter = Math.min(
    circleDiameterPx(circle, maxZoom),
    Math.min(width, height) - 2 * padding,
  );
  const isCovered =
    legend != null &&
    touchesLegend(width / 2, height / 2, diameter / 2, legend);
  return padAround(frame, legend, isCovered);
}

/** Margen para que ningún marcador del encuadre quede bajo la leyenda. */
export function pointsFramePadding(
  frame: MapFrame,
  points: readonly { readonly lng: number; readonly lat: number }[],
  maxZoom: number,
  legend: LegendCorner | null,
): FramePadding {
  if (!legend || points.length === 0) return padAround(frame, legend, false);
  const { width, height, padding } = frame;
  const pixels = points.map((point) => toPixel(point, 0));
  const xs = pixels.map(([x]) => x);
  const ys = pixels.map(([, y]) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  // Escala con la que caben todos, sin pasar del zoom máximo.
  const scale = Math.min(
    2 ** maxZoom,
    (width - 2 * padding) / (right - left),
    (height - 2 * padding) / (bottom - top),
  );
  const isCovered = pixels.some(([x, y]) =>
    touchesLegend(
      width / 2 + (x - (left + right) / 2) * scale,
      height / 2 + (y - (top + bottom) / 2) * scale,
      MARKER_PX,
      legend,
    ),
  );
  return padAround(frame, legend, isCovered);
}

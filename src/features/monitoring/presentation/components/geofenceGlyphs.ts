/**
 * Formas de lugar: el tipo se lee por la forma, no por el color. Fragmentos SVG en caja
 * 0 0 28 28, compartidos por marcadores (DOM), filas y leyenda (React). Solo tokens del DS.
 */
import type { GeofenceTypeCode } from "../../domain";

const SHAPE: Record<GeofenceTypeCode, string> = {
  yard: "M14 4 24 11.5V24H4V11.5Z",
  client: "M14 3 25 14 14 25 3 14Z",
};
const DETAIL: Record<GeofenceTypeCode, string> = {
  yard: '<path d="M11 24v-7.5h6V24Z" fill="var(--card)"/>',
  client: '<circle cx="14" cy="14" r="2.8" fill="var(--card)"/>',
};

/** Forma sola, para filas y leyenda. */
export function geofenceGlyphSvg(type: GeofenceTypeCode): string {
  return `<path d="${SHAPE[type]}" fill="var(--foreground)"/>${DETAIL[type]}`;
}

/** Con franja card de 2 px y filo foreground de 1 px, como las unidades. */
export function geofenceOutlinedGlyphSvg(type: GeofenceTypeCode): string {
  const outline = (color: string, width: number) =>
    `<path d="${SHAPE[type]}" fill="var(--${color})" stroke="var(--${color})" stroke-width="${width}" stroke-linejoin="round"/>`;
  return outline("foreground", 6) + outline("card", 4) + geofenceGlyphSvg(type);
}

const BOTH_SHAPES =
  '<path d="M4 0 8 3V8H0V3Z" fill="var(--foreground)"/><path d="M14 0 18 4 14 8 10 4Z" fill="var(--foreground)"/>';

/** Grupo de lugares: cuadrado con número, en caja 0 0 32 32. El círculo es de unidades. */
export function geofenceGroupSvg(count: number): string {
  return `<rect x=".5" y=".5" width="31" height="31" rx="6" fill="var(--card)" stroke="var(--foreground)"/><g transform="translate(7 5)">${BOTH_SHAPES}</g><text x="16" y="26.5" text-anchor="middle" class="font-mono" font-size="13" font-weight="600" fill="var(--foreground)">${count}</text>`;
}

/** Grupo para la leyenda, sin número: a este tamaño no se leería. */
export const GEOFENCE_LEGEND_GROUP_SVG = `<rect x=".5" y=".5" width="31" height="31" rx="6" fill="var(--card)" stroke="var(--foreground)" stroke-width="2"/><g transform="translate(4.3 10.8) scale(1.3)">${BOTH_SHAPES}</g>`;

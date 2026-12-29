/**
 * Formas de estado del Mapa de flota (lámina 4): la forma dice el estado y el color lo
 * refuerza. Son fragmentos SVG en caja 0 0 28 28, compartidos por marcadores (DOM), filas y
 * leyenda (React). Solo tokens del DS; no interpolar texto de usuario.
 */
import type { FleetUnitSignal } from "../utils/fleetUnits";

const TRUCK_SHAPE =
  '<path d="M9.6 10V6.4Q9.6 2.8 14 2.8 18.4 2.8 18.4 6.4V10Z"/><rect x="8" y="12" width="12" height="13" rx="1.4"/>';
const TRUCK_WINDSHIELD =
  '<path d="M10.9 7.6Q14 5.4 17.1 7.6" fill="none" stroke="var(--card)" stroke-width="1.6" stroke-linecap="round"/>';
const STOPPED_BOX = 'x="4" y="4" width="20" height="20" rx="5"';

function outlined(shape: (paint: string) => string): string {
  return (
    shape(
      'fill="var(--foreground)" stroke="var(--foreground)" stroke-width="6" stroke-linejoin="round"',
    ) +
    shape(
      'fill="var(--card)" stroke="var(--card)" stroke-width="4" stroke-linejoin="round"',
    )
  );
}

function rotated(content: string, courseDeg: number | null): string {
  return courseDeg != null && Number.isFinite(courseDeg)
    ? `<g transform="rotate(${courseDeg} 14 14)">${content}</g>`
    : content;
}

/** Forma sola, para filas y leyenda. */
export function fleetGlyphSvg(
  signal: FleetUnitSignal,
  courseDeg: number | null = null,
): string {
  switch (signal) {
    case "moving":
    case "online":
      return rotated(
        `<g fill="var(--success)">${TRUCK_SHAPE}</g>${TRUCK_WINDSHIELD}`,
        courseDeg,
      );
    case "stopped":
      return `<rect ${STOPPED_BOX} fill="var(--success)"/><path d="M11 9.5v9M17 9.5v9" stroke="var(--success-foreground)" stroke-width="2.8" stroke-linecap="round"/>`;
    case "stale":
      return '<circle cx="14" cy="14" r="9.8" fill="var(--card)" stroke="var(--foreground)" stroke-width="2.2"/><circle cx="14" cy="14" r="5.4" fill="var(--warning)"/>';
    case "offline":
      return '<circle cx="14" cy="14" r="8.6" fill="var(--card)" stroke="var(--muted-foreground)" stroke-width="3.4"/>';
    case "waiting":
      return '<circle cx="14" cy="14" r="9" fill="none" stroke="var(--muted-foreground)" stroke-width="2.6" stroke-dasharray="4 4"/>';
  }
}

/** Forma con contorno card + foreground, para que se lea sobre cualquier fondo del mapa. */
export function fleetOutlinedGlyphSvg(
  signal: FleetUnitSignal,
  courseDeg: number | null = null,
): string {
  const glyph = fleetGlyphSvg(signal, courseDeg);
  if (signal === "moving" || signal === "online") {
    return (
      rotated(
        outlined((paint) => `<g ${paint}>${TRUCK_SHAPE}</g>`),
        courseDeg,
      ) + glyph
    );
  }
  if (signal === "stopped") {
    return outlined((paint) => `<rect ${STOPPED_BOX} ${paint}/>`) + glyph;
  }
  return `<circle cx="14" cy="14" r="14" fill="var(--foreground)"/><circle cx="14" cy="14" r="13" fill="var(--card)"/>${glyph}`;
}

const TRIANGLE = "M0 -6.6 7 5.6H-7Z";

function triangle(color: string, width: number): string {
  return `<path d="${TRIANGLE}" fill="var(--${color})" stroke="var(--${color})" stroke-width="${width}" stroke-linejoin="round"/>`;
}

/** Insignia «!» de alerta, centrada en (0, 0). */
export const FLEET_ALERT_BADGE_SVG =
  triangle("foreground", 5.6) +
  triangle("card", 3.8) +
  triangle("warning", 1.6) +
  '<path d="M0 -3v4" stroke="var(--warning-foreground)" stroke-width="2" stroke-linecap="round"/><circle cx="0" cy="3.7" r="1.15" fill="var(--warning-foreground)"/>';

/** Grupo para la leyenda, en caja 0 0 18 18: sin contorno exterior y con número de 12 px. */
export function fleetLegendGroupSvg(count: number): string {
  return `<circle cx="9" cy="9" r="8" fill="var(--card)" stroke="var(--primary)" stroke-width="2"/><text x="9" y="13.2" text-anchor="middle" class="font-mono" font-size="12" font-weight="600" fill="var(--foreground)">${count}</text>`;
}

/** Punto y línea del lugar real, en caja 0 0 18 18. */
export const FLEET_LEGEND_PLACE_SVG =
  '<path d="M5 13 16 2" stroke="var(--foreground)" stroke-width="1"/><circle cx="5" cy="13" r="3" fill="var(--foreground)"/>';

/** Grupo con número, en caja 0 0 36 36. */
export function fleetGroupSvg(count: number, hasAlert: boolean): string {
  const alertDot = hasAlert
    ? '<g data-fleet-marker-badge="unread"><circle cx="30" cy="6" r="7" fill="var(--foreground)"/><circle cx="30" cy="6" r="6" fill="var(--card)"/><circle cx="30" cy="6" r="4.6" fill="var(--warning)"/></g>'
    : "";
  return `<circle cx="18" cy="18" r="18" fill="var(--foreground)"/><circle cx="18" cy="18" r="17" fill="var(--card)"/><circle cx="18" cy="18" r="14" fill="var(--card)" stroke="var(--primary)" stroke-width="2"/><text x="18" y="22.6" text-anchor="middle" class="font-mono" font-size="13" font-weight="600" fill="var(--foreground)">${count}</text>${alertDot}`;
}
